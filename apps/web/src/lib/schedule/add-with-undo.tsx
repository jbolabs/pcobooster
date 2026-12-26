import { AlreadyScheduled } from "@pcobooster/contracts/faults/already-scheduled";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ReplayMask } from "@/lib/replay-mask";
import { REMOVAL_UNDO_WINDOW_MS } from "@/lib/schedule/held-removals";
import {
  assignPersonMutationOptions,
  formatScheduleClientError,
  removePlanPersonMutationOptions,
} from "@/lib/schedule/plan-person-writes";
import type { AssignPersonInput } from "@/lib/schedule/plan-person-writes";

const announceAdded = (
  queryClient: QueryClient,
  { slot, person }: AssignPersonInput,
  planPersonId: string,
  day: string | null
) => {
  const undo = async () => {
    try {
      await queryClient
        .getMutationCache()
        .build(queryClient, removePlanPersonMutationOptions(queryClient))
        .execute({ planPersonId, context: { ...slot, personId: person.id } });
    } catch {
      toast.error("Couldn’t undo. They are still on the plan.");
    }
  };
  toast(
    <>
      Added <ReplayMask>{person.fullName}</ReplayMask>
      {isNonEmptyString(slot.positionName) ? ` to ${slot.positionName}` : ""}
      {day === null ? "" : `, ${day}`}
    </>,
    {
      duration: REMOVAL_UNDO_WINDOW_MS,
      action: {
        label: "Undo",
        onClick: () => {
          void undo();
        },
      },
    }
  );
};

/**
 * Adds someone to a position. It runs outside any component, because the row that was pressed
 * goes away as soon as its last open slot is filled. With `announce`, for a page that doesn't
 * list who is on a position, a toast names them and can take them off again; give the day where
 * no plan is on screen. Answers whether they were added.
 */
export const addWithUndo = async (
  queryClient: QueryClient,
  input: AssignPersonInput,
  announce: boolean | { readonly day: string }
): Promise<boolean> => {
  try {
    const { data } = await queryClient
      .getMutationCache()
      .build(queryClient, assignPersonMutationOptions(queryClient))
      .execute(input);
    if (announce !== false) {
      announceAdded(
        queryClient,
        input,
        data.id,
        announce === true ? null : announce.day
      );
    }
    return true;
  } catch (error) {
    // Where the list shows them, it is already right.
    if (error instanceof AlreadyScheduled && announce === false) {
      return true;
    }
    toast.error(
      error instanceof Error
        ? formatScheduleClientError(error)
        : "Couldn’t schedule them."
    );
    return false;
  }
};
