import type { PlaceChange } from "@pcobooster/planning-center-models/week-trades";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { listNames } from "@/lib/list-names";
import { ReplayMask } from "@/lib/replay-mask";
import { dateChangeInput } from "@/lib/schedule/change-date";
import { sendHeldRemovals } from "@/lib/schedule/held-removals";
import { writeHeldInTurn } from "@/lib/schedule/held-writes";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
import {
  changeDateMutationOptions,
  tradeDatesMutationOptions,
} from "@/lib/schedule/plan-person-writes";

/** Shows one change now, and writes it once `undone` says it wasn’t taken back. */
const applyChange = async (
  queryClient: QueryClient,
  serviceTypeId: string,
  { from: { week, position, person }, to }: PlaceChange,
  undone: Promise<boolean>
): Promise<void> => {
  const mutations = queryClient.getMutationCache();
  const { kind, input } = dateChangeInput(
    {
      serviceTypeId,
      planId: week.planId,
      dateKey: week.dateKey,
      position,
      person,
    },
    to
  );
  await (kind === "move"
    ? mutations
        .build(queryClient, changeDateMutationOptions(queryClient, undone))
        .execute(input)
    : mutations
        .build(queryClient, tradeDatesMutationOptions(queryClient, undone))
        .execute(input));
};

const peopleOf = ({ from, to }: PlaceChange): string[] =>
  [from.person.name, to.person?.name].filter((name) => name !== undefined);

/**
 * Has two weeks trade a team on screen at once, with one Undo for everyone.
 */
export const tradeTeamWithUndo = async (
  queryClient: QueryClient,
  serviceTypeId: string,
  changes: readonly PlaceChange[],
  /** What the page calls the team and the weeks. */
  labels: {
    readonly team: string;
    readonly first: string;
    readonly second: string;
  }
): Promise<void> => {
  await sendHeldRemovals();
  holdWithUndo(
    `trade-team:${Date.now()}`,
    `${labels.team} traded ${labels.first} and ${labels.second}`,
    async (undone) => {
      const failed = await writeHeldInTurn(
        changes,
        undone,
        async (change, isUndone) => {
          await applyChange(queryClient, serviceTypeId, change, isUndone);
        }
      );
      if (failed.length > 0) {
        toast.error(
          <>
            Couldn’t trade{" "}
            <ReplayMask>{listNames(failed.flatMap(peopleOf))}</ReplayMask>.
            Check both weeks.
          </>
        );
      }
    }
  );
};
