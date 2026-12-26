import { AlreadyScheduled } from "@pcobooster/contracts/faults/already-scheduled";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { REMOVAL_UNDO_WINDOW_MS } from "@/lib/schedule/held-removals";
import {
  assignPersonMutationOptions,
  formatScheduleClientError,
  removePlanPersonMutationOptions,
} from "@/lib/schedule/plan-person-writes";

export interface LineupPick {
  seat: OpenRosterSeat;
  person: PersonWithAvailability;
}

export interface SeatFailure {
  personId: string;
  message: string;
}

interface AddedPerson {
  seat: OpenRosterSeat;
  personId: string;
  planPersonId: string;
}

/** How adding a reviewed lineup is going, seat by seat. */
export interface FillProgress {
  adding: string | null;
  added: ReadonlySet<string>;
  failures: ReadonlyMap<string, SeatFailure>;
}

const NOT_STARTED: FillProgress = {
  adding: null,
  added: new Set(),
  failures: new Map(),
};

/** Runs one write at a time: each patches, and may roll back, the same cached lists. */
const inSequence = async <T>(
  [next, ...rest]: readonly T[],
  run: (item: T) => Promise<void>
): Promise<void> => {
  if (next === undefined) {
    return;
  }
  await run(next);
  await inSequence(rest, run);
};

/**
 * Adds a reviewed lineup one person at a time. A seat Planning Center refuses keeps its reason
 * and the rest carry on; `onFilled` runs when every pick is on the plan.
 */
export const useFillLineup = ({
  serviceTypeId,
  onFilled,
}: {
  serviceTypeId: string;
  onFilled: () => void;
}) => {
  const queryClient = useQueryClient();
  const { mutateAsync: assign } = useMutation(
    assignPersonMutationOptions(queryClient)
  );
  const { mutateAsync: remove } = useMutation(
    removePlanPersonMutationOptions(queryClient)
  );
  const [progress, setProgress] = useState(NOT_STARTED);
  /** Everyone this dialog added, kept across a retry so Undo covers them all. */
  const [undoable, setUndoable] = useState<readonly AddedPerson[]>([]);

  const undo = async (people: readonly AddedPerson[]) => {
    let failed = 0;
    await inSequence(people, async ({ seat, personId, planPersonId }) => {
      try {
        await remove({
          planPersonId,
          context: { serviceTypeId, planId: seat.planId, personId },
        });
      } catch {
        failed += 1;
      }
    });
    if (failed > 0) {
      toast.error(
        `Couldn’t remove ${failed} ${failed === 1 ? "person" : "people"}`
      );
    }
  };

  const fill = async (picks: readonly LineupPick[]) => {
    const added = new Set(progress.added);
    const failures = new Map<string, SeatFailure>();
    const people = [...undoable];
    await inSequence(picks, async ({ seat, person }) => {
      setProgress({ adding: seat.key, added: new Set(added), failures });
      try {
        const { data } = await assign({
          slot: { serviceTypeId, ...seat },
          person,
        });
        added.add(seat.key);
        if (isNonEmptyString(data.id)) {
          people.push({
            seat,
            personId: person.id,
            planPersonId: data.id,
          });
        }
      } catch (error) {
        if (error instanceof AlreadyScheduled) {
          added.add(seat.key);
        } else {
          failures.set(seat.key, {
            personId: person.id,
            message:
              error instanceof Error
                ? formatScheduleClientError(error)
                : "Couldn’t schedule them.",
          });
        }
      }
    });
    setProgress({ adding: null, added, failures });
    setUndoable(people);
    if (failures.size > 0) {
      // The rows say why, but the dialog may be closed by now.
      toast.error(
        `Couldn’t add ${failures.size} ${failures.size === 1 ? "person" : "people"}`
      );
      return;
    }
    onFilled();
    // Someone can take two seats.
    const count =
      new Set(people.map(({ personId }) => personId)).size || added.size;
    toast(`Added ${count} ${count === 1 ? "person" : "people"}`, {
      duration: REMOVAL_UNDO_WINDOW_MS,
      action:
        people.length === 0
          ? undefined
          : {
              label: "Undo",
              onClick: () => {
                void undo(people);
              },
            },
    });
  };

  /** Forgets this lineup's progress, for starting another. */
  const reset = () => {
    setProgress(NOT_STARTED);
    setUndoable([]);
  };

  return { ...progress, fill, reset };
};
