import { positionsWithFewerOpen } from "@pcobooster/planning-center-models/open-seats";
import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import { getSchedulingNotificationState } from "@pcobooster/planning-center-models/scheduling-notifications";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";

import { locateRosterPerson } from "./assign-person";
import type { AssignmentIdentity, RosterAssignment } from "./assignment";
import type { PlanIds } from "./reads";

/** Someone the sheet added, for taking them off again. */
export interface AddedPerson {
  ids: PlanIds;
  identity: AssignmentIdentity;
  seat: OpenRosterSeat;
  /** Their plan's positions before anyone was added. */
  before: readonly TeamPositionGroup[];
}

/** Someone just added, until they answer, are emailed, or are taken off the position. */
export const untouchedAssignment = (
  groups: readonly TeamPositionGroup[],
  identity: AssignmentIdentity
): RosterAssignment | undefined => {
  const person = locateRosterPerson(groups, identity)?.person;
  return person?.status === "pending" &&
    getSchedulingNotificationState(person.notification) !== "sent"
    ? { identity, person }
    : undefined;
};

/** Undo is offered while everyone added to the plan on screen is as they were added. */
export const canUndoLineup = (
  planId: string,
  groups: readonly TeamPositionGroup[],
  added: readonly AssignmentIdentity[]
): boolean =>
  added.length > 0 &&
  added.every(
    (identity) =>
      identity.planId !== planId ||
      untouchedAssignment(groups, identity) !== undefined
  );

const positionKey = ({ planId, teamId, positionId }: AssignmentIdentity) =>
  JSON.stringify([planId, teamId, positionId]);

/**
 * Positions with fewer open spots than before these people were added, leaving out any where
 * someone added is still on. Planning Center doesn't document whether removing someone reopens
 * their spot, and its API can't add one back to a position with none left.
 */
export const spotsNotReopened = async (
  added: readonly AddedPerson[],
  removed: readonly AddedPerson[],
  read: (ids: PlanIds) => Promise<readonly TeamPositionGroup[]>
): Promise<string[]> => {
  const off = new Set(removed);
  const stillFilled = new Set(
    added.flatMap((person) =>
      off.has(person) ? [] : [positionKey(person.identity)]
    )
  );
  const plans = new Map(removed.map((person) => [person.ids.planId, person]));
  const names = await Promise.all(
    [...plans.values()].map(async ({ ids, before }) =>
      positionsWithFewerOpen(
        before,
        await read(ids),
        removed.flatMap(({ seat, identity }) =>
          seat.planId === ids.planId && !stillFilled.has(positionKey(identity))
            ? [seat]
            : []
        )
      )
    )
  );
  return [...new Set(names.flat())];
};
