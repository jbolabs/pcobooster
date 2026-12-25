import type { QueryClient, UseMutationOptions } from "@tanstack/react-query";

import {
  dismissFailedSave,
  retryMutation,
  showFailedSave,
} from "@/lib/failed-save-toast";
import {
  updatePlanPersonStatusMutationOptions,
  updatePlanPersonTimesMutationOptions,
} from "@/lib/schedule/plan-person-writes";
import type {
  UpdatePlanPersonStatusInput,
  UpdatePlanPersonTimesInput,
} from "@/lib/schedule/plan-person-writes";

/** Saves in the background, in order for one person, and offers to try again when it fails. */
const saveInBackground = <
  Input extends { planPersonId: string },
  Data,
  Context,
>(
  queryClient: QueryClient,
  options: UseMutationOptions<Data, Error, Input, Context>,
  input: Input,
  name: string
) => {
  const field = `${name}:${input.planPersonId}`;
  dismissFailedSave(field);
  void retryMutation(
    queryClient,
    {
      ...options,
      scope: { id: `plan-person:${input.planPersonId}` },
      onError: (error, ...rest) => {
        options.onError?.(error, ...rest);
        showFailedSave({
          field,
          name,
          error,
          onRetry: () => {
            saveInBackground(queryClient, options, input, name);
          },
        });
      },
    },
    input
  );
};

/** Saves what changed about someone on a plan once their window has closed. */
export const saveAssignment = (
  queryClient: QueryClient,
  {
    status,
    times,
  }: {
    status: UpdatePlanPersonStatusInput | null;
    times: UpdatePlanPersonTimesInput | null;
  }
) => {
  if (status !== null) {
    saveInBackground(
      queryClient,
      updatePlanPersonStatusMutationOptions(queryClient),
      status,
      "their status"
    );
  }
  if (times !== null) {
    saveInBackground(
      queryClient,
      updatePlanPersonTimesMutationOptions(queryClient),
      times,
      "their times"
    );
  }
};
