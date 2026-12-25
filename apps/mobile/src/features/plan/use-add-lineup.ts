import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import type {
  PersonWithAvailability,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useProductClient } from "../../app-shell/queries";
import { useToasts } from "../../lib/toasts";
import { useOfferUndo } from "../../lib/undo";
import { HeldWrite } from "./held-write";
import { spotsNotReopened, untouchedAssignment } from "./lineup-undo";
import type { AddedPerson } from "./lineup-undo";
import { planReads } from "./reads";
import type { PlanIds } from "./reads";
import { usePlanWriters } from "./use-plan-writer";

/** Someone to add to one seat of a plan. */
export interface LineupPick {
  ids: PlanIds;
  /** The plan's positions before anyone was added. */
  groups: readonly TeamPositionGroup[];
  seat: OpenRosterSeat;
  person: PersonWithAvailability;
}

/** The seat's position on the plan, or a new one there when only an earlier plan had it. */
const positionOf = ({ groups, seat }: LineupPick): TeamPosition =>
  groups
    .find(({ teamId }) => teamId === seat.teamId)
    ?.positions.find(({ id }) => id === seat.positionId) ?? {
    id: seat.positionId,
    name: seat.positionName,
    teamId: seat.teamId,
    teamName: seat.teamName,
    source: "team_position",
    neededCount: 0,
  };

/** One at a time across plans: each write edits the same cached history. */
const inTurn = async <T>(
  [item, ...rest]: readonly T[],
  run: (item: T) => Promise<void>
): Promise<void> => {
  if (item === undefined) {
    return;
  }
  await run(item);
  await inTurn(rest, run);
};

/** Offers Undo for everyone a lineup added, and says which open spots didn't come back. */
const useOfferLineupUndo = () => {
  const context = useProductClient();
  const cache = useQueryClient();
  const writerFor = usePlanWriters();
  const toasts = useToasts();
  const offerUndo = useOfferUndo();
  return async (added: readonly AddedPerson[]) => {
    const held = new HeldWrite();
    offerUndo(
      `Added ${added.length} ${added.length === 1 ? "person" : "people"}`,
      held
    );
    if (await held.released) {
      return;
    }
    const removed: AddedPerson[] = [];
    await inTurn(added, async (person) => {
      const current = cache.getQueryData(
        planReads.groups(context, person.ids).queryKey
      );
      const assignment = untouchedAssignment(current ?? [], person.identity);
      // One Planning Center refuses stays on, and the writer says why.
      if (
        assignment !== undefined &&
        (await writerFor(person.ids).remove(assignment))
      ) {
        removed.push(person);
      }
    });
    try {
      const names = await spotsNotReopened(
        added,
        removed,
        async ({ serviceTypeId, planId }) =>
          await context.client.run((api) =>
            api.catalog.teamPositions({
              params: { serviceTypeId, planId },
              query: {},
            })
          )
      );
      if (names.length > 0) {
        toasts.showError(`Check open spots: ${names.join(", ")}`, {
          detail:
            "Planning Center shows fewer than before you added people. Add them again there if you still need them.",
        });
      }
    } catch {
      toasts.showError("Couldn’t check that the open spots came back.", {
        detail: "Look at the plan in Planning Center.",
      });
    }
  };
};

/** Adds a reviewed lineup one person at a time, then closes the sheet and offers Undo. */
export const useAddLineup = (onClose: () => void) => {
  const writerFor = usePlanWriters();
  const offerLineupUndo = useOfferLineupUndo();
  /** How many are on their plan so far, once adding starts. */
  const [addedCount, setAddedCount] = useState<number | null>(null);
  const add = async (picks: readonly LineupPick[]) => {
    setAddedCount(0);
    const people: AddedPerson[] = [];
    // A refused one stays open on its plan, and the writer says why.
    await inTurn(picks, async (pick) => {
      const { ids, groups, seat, person } = pick;
      const result = await writerFor(ids).assign(
        person,
        positionOf(pick),
        seat.teamName,
        false
      );
      if (result === "scheduled") {
        people.push({
          ids,
          seat,
          before: groups,
          identity: {
            planId: ids.planId,
            teamId: seat.teamId,
            positionId: seat.positionId,
            personId: person.id,
          },
        });
      }
      setAddedCount((count) => (count ?? 0) + 1);
    });
    onClose();
    if (people.length > 0) {
      await offerLineupUndo(people);
    }
  };
  return { addedCount, add };
};
