import { closeSpots, openSpots } from "@pcobooster/client/open-spots";
import { countSpots } from "@pcobooster/planning-center-models/usual-staffing";
import type { UsualSpot } from "@pcobooster/planning-center-models/usual-staffing";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { savedTeamPositions } from "@/lib/plan-cache";
import { queryKeys, scheduleMutationKey } from "@/lib/query-keys";
import { REMOVAL_UNDO_WINDOW_MS } from "@/lib/schedule/held-removals";
import { productClient } from "@/product-client";

const spotsLabel = (count: number): string =>
  `${count} ${count === 1 ? "spot" : "spots"}`;

interface Opened {
  readonly ids: readonly string[];
  readonly count: number;
}

const NOTHING: Opened = { ids: [], count: 0 };

/**
 * Opens spots on a plan and offers one Undo for all of them. `onOpened` runs once every spot is
 * open and the plan shows them; until then `failed` holds the positions to try again.
 */
export const useOpenSpots = (
  plan: { serviceTypeId: string; planId: string },
  onOpened: () => void
) => {
  const queryClient = useQueryClient();
  /** Everything opened from here, kept across a retry so Undo covers it all. */
  const [opened, setOpened] = useState(NOTHING);
  const [failed, setFailed] = useState<readonly UsualSpot[]>([]);
  const refresh = async () => {
    savedTeamPositions.clear();
    await queryClient.invalidateQueries({
      queryKey: queryKeys.teamPositions(plan.serviceTypeId, plan.planId, null),
    });
  };

  const close = async (ids: readonly string[]) => {
    try {
      await closeSpots(productClient, plan, ids);
    } catch {
      toast.error("Couldn’t undo. Some spots are still open.");
    }
    await refresh();
  };

  const mutation = useMutation({
    mutationKey: [...scheduleMutationKey, "open-spots", plan.planId],
    mutationFn: async (spots: readonly UsualSpot[]) => {
      const result = await openSpots(productClient, plan, spots);
      await refresh();
      return result;
    },
    onSuccess: (result) => {
      const ids = [...opened.ids, ...result.openedIds];
      const count = opened.count + result.openedCount;
      setOpened({ ids, count });
      setFailed(result.failed);
      if (result.failed.length > 0) {
        // The rows say which, but the dialog may be closed by now.
        toast.error(`Couldn’t open ${spotsLabel(countSpots(result.failed))}`);
        return;
      }
      onOpened();
      if (ids.length === 0) {
        toast("These spots were already open");
        return;
      }
      toast(`Opened ${spotsLabel(count)}`, {
        duration: REMOVAL_UNDO_WINDOW_MS,
        action: {
          label: "Undo",
          onClick: () => {
            void close(ids);
          },
        },
      });
    },
  });
  return { ...mutation, failed };
};
