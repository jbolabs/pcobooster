import { useMutation, useQueryClient } from "@tanstack/react-query";

import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import type { ScheduleMutationInvalidateContext } from "@/hooks/use-schedule-cache-optimism";
import { removePlanPersonMutationOptions } from "@/lib/schedule/plan-person-writes";

/** The fault's message (written for people), or the failure's own; never blank. */
const formatUnscheduleError = (error: Error): string =>
  error.message === "" ? "Failed to unschedule" : error.message;

export const useUnschedulePlanPerson = ({
  onSuccess,
  onError,
}: {
  onSuccess?: () => void;
  onError?: (message: string) => void;
} = {}) => {
  const queryClient = useQueryClient();

  const unscheduleMutation = useMutation(
    removePlanPersonMutationOptions(queryClient)
  );

  const handleUnschedule = (
    planPersonId: string | null | undefined,
    context?: ScheduleMutationInvalidateContext
  ) => {
    if (!isSavedPlanPersonId(planPersonId) || unscheduleMutation.isPending) {
      return;
    }
    unscheduleMutation.mutate(
      { planPersonId, context },
      {
        onSuccess,
        onError: (error) => {
          onError?.(formatUnscheduleError(error));
        },
      }
    );
  };

  return { isUnscheduling: unscheduleMutation.isPending, handleUnschedule };
};
