import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type {
  PersonWithAvailability,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ReplayMask } from "@/lib/replay-mask";
import {
  cachedPositions,
  checkOpenSpots,
} from "@/lib/schedule/check-open-spots";
import { REMOVAL_UNDO_WINDOW_MS } from "@/lib/schedule/held-removals";
import {
  assignPersonMutationOptions,
  formatScheduleClientError,
  removePlanPersonMutationOptions,
} from "@/lib/schedule/plan-person-writes";
import type { AssignPersonInput } from "@/lib/schedule/plan-person-writes";

type AddInput = Omit<AssignPersonInput, "person"> & {
  person: PersonWithAvailability;
};

const announceAdded = (
  queryClient: QueryClient,
  { slot, person }: AddInput,
  planPersonId: string,
  before: readonly TeamPositionGroup[] | undefined
) => {
  const undo = async () => {
    try {
      await queryClient
        .getMutationCache()
        .build(queryClient, removePlanPersonMutationOptions(queryClient))
        .execute({ planPersonId, context: { ...slot, personId: person.id } });
    } catch {
      toast.error("Couldn’t undo. They are still on the plan.");
      return;
    }
    if (before !== undefined) {
      const { serviceTypeId, planId, teamId, positionId, positionName } = slot;
      await checkOpenSpots([
        {
          serviceTypeId,
          planId,
          before,
          seats: [
            { teamId, positionId, positionName: positionName ?? "Position" },
          ],
        },
      ]);
    }
  };
  toast(
    <>
      Added <ReplayMask>{person.fullName}</ReplayMask>
      {isNonEmptyString(slot.positionName) ? ` to ${slot.positionName}` : ""}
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
 * list who is on a position, a toast names them and can take them off again.
 */
export const addWithUndo = async (
  queryClient: QueryClient,
  input: AddInput,
  announce: boolean
): Promise<void> => {
  const before = cachedPositions(queryClient, input.slot);
  try {
    const { data } = await queryClient
      .getMutationCache()
      .build(queryClient, assignPersonMutationOptions(queryClient))
      .execute(input);
    if (announce) {
      announceAdded(queryClient, input, data.id, before);
    }
  } catch (error) {
    toast.error(
      error instanceof Error
        ? formatScheduleClientError(error)
        : "Couldn’t schedule them."
    );
  }
};
