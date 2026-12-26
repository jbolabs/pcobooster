import type { UnansweredRequest } from "@pcobooster/planning-center-models/people-to-check";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import { ReplayMask } from "@/lib/replay-mask";
import { sendHeldRemovals } from "@/lib/schedule/held-removals";
import { writeHeldInTurn } from "@/lib/schedule/held-writes";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
import { updatePlanPersonStatusMutationOptions } from "@/lib/schedule/plan-person-writes";

const ANSWERS = {
  confirmed: { status: "C", label: "Confirmed" },
  declined: { status: "D", label: "Declined" },
} as const;

/** Gives one answer to every request of someone's on screen at once, with one Undo for all. */
export const answerAllWithUndo = async (
  queryClient: QueryClient,
  {
    serviceTypeId,
    requests,
    name,
  }: {
    serviceTypeId: string;
    requests: readonly UnansweredRequest[];
    name: string;
  },
  answer: keyof typeof ANSWERS
): Promise<void> => {
  // Someone just assigned can't change until their assign lands.
  const saved = requests.filter(({ person }) =>
    isSavedPlanPersonId(person.planPersonId)
  );
  if (saved.length === 0) {
    return;
  }
  await sendHeldRemovals();
  const { status, label } = ANSWERS[answer];
  holdWithUndo(
    `answer-all:${saved[0].person.planPersonId}`,
    <>
      {label} {saved.length} for <ReplayMask>{name}</ReplayMask>
    </>,
    async (undone) => {
      const failed = await writeHeldInTurn(
        saved,
        undone,
        async ({ planId, position, person }, isUndone) => {
          await queryClient
            .getMutationCache()
            .build(
              queryClient,
              updatePlanPersonStatusMutationOptions(queryClient, isUndone)
            )
            .execute({
              planPersonId: person.planPersonId,
              status,
              context: {
                serviceTypeId,
                planId,
                personId: person.personId,
                teamId: position.teamId,
                positionId: position.id,
              },
            });
        }
      );
      if (failed.length > 0) {
        toast.error(
          <>
            Couldn’t save {failed.length} of {saved.length} for{" "}
            <ReplayMask>{name}</ReplayMask>.
          </>
        );
      }
    }
  );
};
