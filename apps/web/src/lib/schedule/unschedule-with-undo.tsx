import { failureMessage } from "@pcobooster/client/product-client";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import { ReplayMask } from "@/lib/replay-mask";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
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
  holdWithUndo(
    `plan-person:${input.planPersonId}`,
    <>
      Unscheduled <ReplayMask>{name}</ReplayMask>
    </>,
    async (undone) => {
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
          error instanceof Error
            ? failureMessage(error, "Couldn’t unschedule them.")
            : "Couldn’t unschedule them."
        );
      }
    }
  );
};
