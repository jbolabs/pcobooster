import { failureMessage } from "@pcobooster/client/product-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import type {
  OptimisticPlanPersonStatusCode,
  ScheduleMutationInvalidateContext,
} from "@/hooks/use-schedule-cache-optimism";
import { updatePlanPersonStatusMutationOptions } from "@/lib/schedule/plan-person-writes";

export type PlanPersonStatusCode = OptimisticPlanPersonStatusCode;

export const useUpdatePlanPersonStatus = ({
  onSuccess,
  onError,
}: {
  onSuccess?: () => void;
  onError?: (message: string) => void;
} = {}) => {
  const queryClient = useQueryClient();
  const [updateError, setUpdateError] = useState<string | null>(null);
  const options = updatePlanPersonStatusMutationOptions(queryClient);

  const updateMutation = useMutation({
    ...options,
    onSuccess: (...args) => {
      options.onSuccess?.(...args);
      onSuccess?.();
    },
    onError: (...args) => {
      options.onError?.(...args);
      const message = failureMessage(args[0], "Couldn’t change the status.");
      setUpdateError(message);
      onError?.(message);
    },
  });

  const handleUpdate = (
    planPersonId: string | null | undefined,
    status: PlanPersonStatusCode,
    context?: ScheduleMutationInvalidateContext
  ) => {
    if (!isSavedPlanPersonId(planPersonId) || updateMutation.isPending) {
      return;
    }

    setUpdateError(null);
    updateMutation.mutate({ planPersonId, status, context });
  };

  return {
    isUpdating: updateMutation.isPending,
    updateError,
    handleUpdate,
    updateStatusAsync: async (
      planPersonId: string | null | undefined,
      status: PlanPersonStatusCode,
      context?: ScheduleMutationInvalidateContext
    ) => {
      if (!isSavedPlanPersonId(planPersonId)) {
        throw new Error("Missing plan person");
      }
      if (updateMutation.isPending) {
        throw new Error("Status update already in progress");
      }

      setUpdateError(null);
      await updateMutation.mutateAsync({ planPersonId, status, context });
    },
  };
};
