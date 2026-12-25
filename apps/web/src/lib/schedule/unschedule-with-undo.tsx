import { failureMessage } from "@pcobooster/client/product-client";
import type { MutationOptions, QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import { ReplayMask } from "@/lib/replay-mask";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
import {
  removePlanPersonMutationOptions,
  updatePlanPersonStatusMutationOptions,
} from "@/lib/schedule/plan-person-writes";
import type {
  RemovePlanPersonInput,
  UpdatePlanPersonStatusInput,
} from "@/lib/schedule/plan-person-writes";

const holdPlanPersonChange = <
  Input extends RemovePlanPersonInput,
  Data,
  Context,
>(
  queryClient: QueryClient,
  input: Input,
  message: ReactNode,
  failure: string,
  optionsFor: (
    undone: Promise<boolean>
  ) => MutationOptions<Data, Error, Input, Context>
) => {
  if (!isSavedPlanPersonId(input.planPersonId)) {
    return;
  }
  holdWithUndo(`plan-person:${input.planPersonId}`, message, async (undone) => {
    try {
      await queryClient
        .getMutationCache()
        .build(queryClient, optionsFor(undone))
        .execute(input);
    } catch (error) {
      toast.error(
        error instanceof Error ? failureMessage(error, failure) : failure
      );
    }
  });
};

/**
 * Takes someone off a plan on screen now, and in Planning Center once the undo window passes.
 * It counts as an unfinished write until then, so no refetch brings them back early.
 */
export const unscheduleWithUndo = (
  queryClient: QueryClient,
  input: RemovePlanPersonInput,
  name: string
) => {
  holdPlanPersonChange(
    queryClient,
    input,
    <>
      Unscheduled <ReplayMask>{name}</ReplayMask>
    </>,
    "Couldn’t unschedule them.",
    (undone) => removePlanPersonMutationOptions(queryClient, undone)
  );
};

/** Declines for someone the same way, where the answer takes them off the page. */
export const declineWithUndo = (
  queryClient: QueryClient,
  input: Omit<UpdatePlanPersonStatusInput, "status">,
  name: string
) => {
  holdPlanPersonChange(
    queryClient,
    { ...input, status: "D" as const },
    <>
      Declined for <ReplayMask>{name}</ReplayMask>
    </>,
    "Couldn’t change the status.",
    (undone) => updatePlanPersonStatusMutationOptions(queryClient, undone)
  );
};
