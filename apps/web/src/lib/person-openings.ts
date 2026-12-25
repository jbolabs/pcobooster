import type { TeamPositions } from "@pcobooster/contracts/http/people-schemas";
import { usesRoster } from "@pcobooster/planning-center-models/open-seats";
import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { allOpenSlots } from "@pcobooster/planning-center-models/usual-staffing";

/** The ids of the positions someone is on the roster for. */
export const positionIdsOf = (
  positions: TeamPositions["positions"],
  personId: string
): string[] =>
  positions.flatMap(({ id, people }) =>
    people.some((person) => person.personId === personId) ? [id] : []
  );

const needsSomeone = (position: TeamPosition): boolean =>
  allOpenSlots(position) > 0 || (position.declinedPeople ?? []).length > 0;

/** The open positions on one plan they could take; none once they are on that plan. */
export const openingsFor = (
  groups: readonly TeamPositionGroup[],
  personId: string,
  positionIds: ReadonlySet<string>
): TeamPosition[] => {
  const positions = groups.flatMap((group) => group.positions);
  const isOnPlan = positions.some((position) =>
    (position.filledPeople ?? []).some((person) => person.personId === personId)
  );
  return isOnPlan
    ? []
    : positions.filter(
        (position) =>
          positionIds.has(position.id) &&
          usesRoster(position) &&
          needsSomeone(position)
      );
};
