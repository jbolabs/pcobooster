import { getSchedulingNotificationState } from "@pcobooster/planning-center-models/scheduling-notifications";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";

import { locateRosterPerson } from "./assign-person";
import type { AssignmentIdentity, RosterAssignment } from "./assignment";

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
