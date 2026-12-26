import { samePositionName } from "./add-position";
import { openSlotCount } from "./open-seats";
import type { TeamPositionGroup } from "./types";

/** A position someone could move to on the team they are on. */
export interface MoveTarget {
  id: string;
  name: string;
  openCount: number;
}

/**
 * Their team's other positions by name: the plan's, then those the team has that the plan
 * doesn't. Any the person is on already are left out, as Planning Center allows each once.
 */
export const positionsToMoveTo = (
  onPlan: TeamPositionGroup,
  team: TeamPositionGroup | undefined,
  { personId, positionId }: { personId: string; positionId: string }
): MoveTarget[] => {
  const notOnPlan = (team?.positions ?? []).filter(
    ({ name }) =>
      !onPlan.positions.some((position) =>
        samePositionName(position.name, name)
      )
  );
  const targets: MoveTarget[] = [];
  for (const position of [...onPlan.positions, ...notOnPlan]) {
    const isOn = position.filledPeople?.some(
      (person) => (person.personId ?? person.id) === personId
    );
    if (position.id !== positionId && isOn !== true) {
      targets.push({
        id: position.id,
        name: position.name,
        openCount: openSlotCount(position),
      });
    }
  }
  return targets.toSorted((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true })
  );
};
