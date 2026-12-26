import { closeSpots, openSpots } from "@pcobooster/client/open-spots";
import { countSpots } from "@pcobooster/planning-center-models/usual-staffing";
import type { UsualSpot } from "@pcobooster/planning-center-models/usual-staffing";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { inTurn } from "@/lib/in-turn";
import { savedTeamPositions } from "@/lib/plan-cache";
import { queryKeys, scheduleMutationKey } from "@/lib/query-keys";
import { REMOVAL_UNDO_WINDOW_MS } from "@/lib/schedule/held-removals";
import { productClient } from "@/product-client";

const spotsLabel = (count: number): string =>
  `${count} ${count === 1 ? "spot" : "spots"}`;

interface OpenedOnPlan {
  readonly planId: string;
  /** The records made, for Undo to take back. */
  readonly ids: readonly string[];
  readonly count: number;
  /** The positions to try again there. */
  readonly failed: readonly UsualSpot[];
}

/** Everything opened on each plan so far, with what is left to try again. */
const addAttempt = (
  before: readonly OpenedOnPlan[],
  attempt: readonly OpenedOnPlan[]
): OpenedOnPlan[] =>
  attempt.map((now) => {
    const earlier = before.find(({ planId }) => planId === now.planId);
    return earlier === undefined
      ? now
      : {
          ...now,
          ids: [...earlier.ids, ...now.ids],
          count: earlier.count + now.count,
        };
  });

const hasFailed = ({ failed }: OpenedOnPlan): boolean => failed.length > 0;

const countOpened = (opened: readonly OpenedOnPlan[]): number =>
  opened.reduce((sum, { count }) => sum + count, 0);

/**
 * Opens the same spots on one plan or several and offers one Undo for all of them. `onOpened`
 * runs once every spot is open and the plans show them; until then `unfinished` holds the
 * plans to try again.
 */
export const useOpenSpots = (
  {
    serviceTypeId,
    planIds,
  }: { serviceTypeId: string; planIds: readonly string[] },
  onOpened: () => void
) => {
  const queryClient = useQueryClient();
  /** Everything opened from here, kept across a retry so Undo covers it all. */
  const [opened, setOpened] = useState<readonly OpenedOnPlan[]>([]);
  const refresh = async (planId: string) => {
    savedTeamPositions.clear();
    await queryClient.invalidateQueries({
      queryKey: queryKeys.teamPositions(serviceTypeId, planId, null),
    });
  };

  const close = async (plans: readonly OpenedOnPlan[]) => {
    const { failed } = await inTurn(plans, async ({ planId, ids }) => {
      await closeSpots(productClient, { serviceTypeId, planId }, ids);
    });
    if (failed.length > 0) {
      toast.error("Couldn’t undo. Some spots are still open.");
    }
    await Promise.all(
      plans.map(async ({ planId }) => {
        await refresh(planId);
      })
    );
  };

  const openOn = async (
    planId: string,
    spots: readonly UsualSpot[]
  ): Promise<OpenedOnPlan> => {
    const left = opened.find((plan) => plan.planId === planId)?.failed;
    const leftIds = new Set(left?.map(({ positionId }) => positionId));
    const result = await openSpots(
      productClient,
      { serviceTypeId, planId },
      left === undefined
        ? spots
        : spots.filter(({ positionId }) => leftIds.has(positionId))
    );
    await refresh(planId);
    return {
      planId,
      ids: result.openedIds,
      count: result.openedCount,
      failed: result.failed,
    };
  };

  const mutation = useMutation({
    mutationKey: [...scheduleMutationKey, "open-spots", ...planIds],
    // `openOn` answers with what failed, so every plan is among the done ones.
    mutationFn: async (spots: readonly UsualSpot[]) => {
      const { done } = await inTurn(
        planIds,
        async (planId) => await openOn(planId, spots)
      );
      return done.map(({ result }) => result);
    },
    onSuccess: (attempt) => {
      const all = addAttempt(opened, attempt);
      setOpened(all);
      const notOpened = countSpots(all.flatMap((plan) => plan.failed));
      if (notOpened > 0) {
        // The rows say which, but the dialog may be closed by now.
        toast.error(`Couldn’t open ${spotsLabel(notOpened)}`);
        return;
      }
      onOpened();
      const count = countOpened(all);
      if (count === 0) {
        toast("These spots were already open");
        return;
      }
      toast(`Opened ${spotsLabel(count)}`, {
        duration: REMOVAL_UNDO_WINDOW_MS,
        action: {
          label: "Undo",
          onClick: () => {
            void close(all);
          },
        },
      });
    },
  });
  return { ...mutation, unfinished: opened.filter(hasFailed) };
};
