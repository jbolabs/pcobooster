/** Who leads each item, named from the plan's team: assignments carry only ids. */
import type {
  PlanItem,
  PlanItemLeader,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

export interface ItemLeader {
  /** A person's name, or a position's while nobody is in it. Null when neither is on the plan. */
  name: string | null;
  /** `open` is a position waiting for someone; `away` is a leader the plan's team doesn't have. */
  status: "scheduled" | "declined" | "open" | "away";
}

const AWAY: ItemLeader = { name: null, status: "away" };

const personLeader = (
  personId: string,
  positions: readonly TeamPosition[]
): ItemLeader => {
  const scheduled = positions
    .flatMap(({ filledPeople }) => filledPeople ?? [])
    .find((person) => person.personId === personId);
  if (scheduled !== undefined) {
    return { name: scheduled.name, status: "scheduled" };
  }
  const declined = positions
    .flatMap(({ declinedPeople }) => declinedPeople ?? [])
    .find((person) => person.personId === personId);
  return declined === undefined
    ? AWAY
    : { name: declined.name, status: "declined" };
};

const positionLeaders = (
  positionId: string,
  positions: readonly TeamPosition[]
): ItemLeader[] => {
  const position = positions.find(({ id }) => id === positionId);
  if (position === undefined) {
    return [AWAY];
  }
  const people = position.filledPeople ?? [];
  return people.length === 0
    ? [{ name: position.name, status: "open" }]
    : people.map(({ name }) => ({ name, status: "scheduled" }));
};

const leadersOf = (
  { kind, id }: PlanItemLeader,
  positions: readonly TeamPosition[]
): ItemLeader[] =>
  kind === "person"
    ? [personLeader(id, positions)]
    : positionLeaders(id, positions);

/**
 * Nobody until the team has loaded. Someone assigned by name and through their position leads
 * once, not twice.
 */
export const itemLeaders = (
  item: PlanItem,
  groups: readonly TeamPositionGroup[] | null
): ItemLeader[] => {
  if (groups === null) {
    return [];
  }
  const positions = groups.flatMap((group) => group.positions);
  const leaders = (item.leaders ?? []).flatMap((leader) =>
    leadersOf(leader, positions)
  );
  return [
    ...new Map(
      leaders.map((leader) => [`${leader.status}:${leader.name}`, leader])
    ).values(),
  ];
};
