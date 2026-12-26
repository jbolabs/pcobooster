import { getSchedulingNotificationState } from "@pcobooster/planning-center-models/scheduling-notifications";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";

import { locateRosterPerson } from "./assign-person";
import type { AssignmentIdentity, RosterAssignment } from "./assignment";
import type { PlanIds } from "./reads";

/** Someone the sheet added, for taking them off again. */
export interface AddedPerson {
  ids: PlanIds;
  identity: AssignmentIdentity;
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
