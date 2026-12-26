import { failureMessage } from "@pcobooster/client/product-client";
import type { MutationOptions, QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import { ReplayMask } from "@/lib/replay-mask";
import { sendHeldRemovals } from "@/lib/schedule/held-removals";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
import {
  changeDateMutationOptions,
  formatScheduleClientError,
  movePlanPersonMutationOptions,
  removePlanPersonMutationOptions,
  isHalfTraded,
  replacePersonMutationOptions,
  tradeDatesMutationOptions,
  updatePlanPersonStatusMutationOptions,
} from "@/lib/schedule/plan-person-writes";
import type {
  ChangeDateInput,
  MovePlanPersonInput,
  RemovePlanPersonInput,
  ReplacePersonInput,
  TradeDatesInput,
  UpdatePlanPersonStatusInput,
} from "@/lib/schedule/plan-person-writes";

const holdPlanPersonChange = <Input, Data, Context>(
  queryClient: QueryClient,
  planPersonId: string,
  input: Input,
  message: ReactNode,
  failure: string,
  optionsFor: (
    undone: Promise<boolean>
  ) => MutationOptions<Data, Error, Input, Context>,
  describe: (error: Error, fallback: string) => string = failureMessage,
  /** What else can wait on the same person at once. */
  kind: "plan-person" | "move" = "plan-person"
) => {
  if (!isSavedPlanPersonId(planPersonId)) {
    return;
  }
  holdWithUndo(`${kind}:${planPersonId}`, message, async (undone) => {
    try {
      await queryClient
        .getMutationCache()
        .build(queryClient, optionsFor(undone))
        .execute(input);
    } catch (error) {
      toast.error(error instanceof Error ? describe(error, failure) : failure);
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
    input.planPersonId,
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
    input.planPersonId,
    { ...input, status: "D" as const },
    <>
      Declined for <ReplayMask>{name}</ReplayMask>
    </>,
    "Couldn’t change the status.",
    (undone) => updatePlanPersonStatusMutationOptions(queryClient, undone)
  );
};

/** Puts someone in another person's place the same way. */
export const replaceWithUndo = (
  queryClient: QueryClient,
  input: ReplacePersonInput,
  replacedName: string
) => {
  holdPlanPersonChange(
    queryClient,
    input.replaced.planPersonId,
    input,
    <>
      Replaced <ReplayMask>{replacedName}</ReplayMask> with{" "}
      <ReplayMask>{input.person.fullName}</ReplayMask>
    </>,
    "Couldn’t replace them.",
    (undone) => replacePersonMutationOptions(queryClient, undone),
    formatScheduleClientError
  );
};

/** Gives someone another date in place of theirs the same way. */
export const changeDateWithUndo = async (
  queryClient: QueryClient,
  input: ChangeDateInput,
  dates: { first: string; second: string }
): Promise<void> => {
  await sendHeldRemovals();
  holdPlanPersonChange(
    queryClient,
    input.left.planPersonId,
    input,
    <>
      Moved <ReplayMask>{input.person.fullName}</ReplayMask> from {dates.first}{" "}
      to {dates.second}
    </>,
    "Couldn’t change their date.",
    (undone) => changeDateMutationOptions(queryClient, undone),
    formatScheduleClientError
  );
};

/** Has two people take each other's dates the same way. `dates` are how the page names them. */
export const tradeWithUndo = async (
  queryClient: QueryClient,
  input: TradeDatesInput,
  dates: { first: string; second: string }
): Promise<void> => {
  await sendHeldRemovals();
  const { first, second } = input;
  holdPlanPersonChange(
    queryClient,
    first.replaced.planPersonId,
    input,
    <>
      <ReplayMask>{first.person.fullName}</ReplayMask> is on {dates.first}, and{" "}
      <ReplayMask>{second.person.fullName}</ReplayMask> on {dates.second}
    </>,
    "Couldn’t trade dates.",
    (undone) => tradeDatesMutationOptions(queryClient, undone),
    (failed, fallback) =>
      isHalfTraded(failed)
        ? `${dates.first} was traded, but ${dates.second} wasn’t. Check who is on ${dates.second}.`
        : failureMessage(failed, fallback)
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
    input.planPersonId,
    input,
    <>
      Moved <ReplayMask>{name}</ReplayMask> to {input.to.positionName}
    </>,
    "Couldn’t move them.",
    (undone) => movePlanPersonMutationOptions(queryClient, undone),
    failureMessage,
    "move"
  );
};
