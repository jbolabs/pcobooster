import { failureMessage } from "@pcobooster/client/product-client";
import type { MutationOptions, QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import { ReplayMask } from "@/lib/replay-mask";
import { sendHeldRemovals } from "@/lib/schedule/held-removals";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
import {
  movePlanPersonMutationOptions,
  removePlanPersonMutationOptions,
  updatePlanPersonStatusMutationOptions,
} from "@/lib/schedule/plan-person-writes";
import type {
  MovePlanPersonInput,
  RemovePlanPersonInput,
  UpdatePlanPersonStatusInput,
} from "@/lib/schedule/plan-person-writes";

const holdPlanPersonChange = <
  Input extends { planPersonId: string },
  Data,
  Context,
>(
  queryClient: QueryClient,
  input: Input,
  message: ReactNode,
  failure: string,
  optionsFor: (
    undone: Promise<boolean>
  ) => MutationOptions<Data, Error, Input, Context>,
  /** What else can wait on the same person at once. */
  kind: "plan-person" | "move" = "plan-person"
) => {
  if (!isSavedPlanPersonId(input.planPersonId)) {
    return;
  }
  holdWithUndo(`${kind}:${input.planPersonId}`, message, async (undone) => {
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

/**
 * Puts someone on another position of their team the same way. Anything still waiting goes first,
 * so moving them twice, or back, saves in the order it was done.
 */
export const moveWithUndo = async (
  queryClient: QueryClient,
  input: MovePlanPersonInput,
  name: string
): Promise<void> => {
  await sendHeldRemovals();
  holdPlanPersonChange(
    queryClient,
    input,
    <>
      Moved <ReplayMask>{name}</ReplayMask> to {input.to.positionName}
    </>,
    "Couldn’t move them.",
    (undone) => movePlanPersonMutationOptions(queryClient, undone),
    "move"
  );
};
