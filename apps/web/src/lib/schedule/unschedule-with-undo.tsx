import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import { ReplayMask } from "@/lib/replay-mask";
import {
  holdRemoval,
  REMOVAL_UNDO_WINDOW_MS,
} from "@/lib/schedule/held-removals";
import { removePlanPersonMutationOptions } from "@/lib/schedule/plan-person-writes";
import type { RemovePlanPersonInput } from "@/lib/schedule/plan-person-writes";

/**
 * Takes someone off a plan on screen now, and in Planning Center once the undo window passes.
 * It counts as an unfinished write until then, so no refetch brings them back early.
 */
export const unscheduleWithUndo = (
  queryClient: QueryClient,
  input: RemovePlanPersonInput,
  name: string
) => {
  if (!isSavedPlanPersonId(input.planPersonId)) {
    return;
  }
  const toastId = `unschedule:${input.planPersonId}`;
  const end = holdRemoval(input.planPersonId, async (undone) => {
    const closeUndo = async () => {
      await undone;
      toast.dismiss(toastId);
    };
    void closeUndo();
    try {
      await queryClient
        .getMutationCache()
        .build(
          queryClient,
          removePlanPersonMutationOptions(queryClient, undone)
        )
        .execute(input);
    } catch (error) {
      toast.error(
        error instanceof Error && error.message !== ""
          ? error.message
          : "Failed to unschedule"
      );
    }
  });
  if (end === null) {
    return;
  }
  toast(
    <>
      Unscheduled <ReplayMask>{name}</ReplayMask>
    </>,
    {
      id: toastId,
      duration: REMOVAL_UNDO_WINDOW_MS,
      action: {
        label: "Undo",
        onClick: () => {
          end(true);
        },
      },
    }
  );
};
