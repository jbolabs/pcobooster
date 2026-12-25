import { isDeclinedAssignmentStatus } from "@pcobooster/planning-center-models/candidate-frequency";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import type {
  FilledPositionPerson,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

export interface WeekPerson {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly photoThumbnailUrl: string | null;
}

export interface WeekAssignment {
  readonly teamName: string;
  readonly position: TeamPosition;
  readonly person: FilledPositionPerson;
  /** On this row's team; false for another team they serve on that week. */
  readonly onTeam: boolean;
}

export interface WeekPersonCell {
  readonly assignments: readonly WeekAssignment[];
  /** Turned this team down that week, and isn't on it otherwise. */
  readonly declined: boolean;
}

export interface WeeksPeopleRow {
  readonly person: WeekPerson;
  /** Weeks they serve on any team. */
  readonly served: number;
  /** One cell per plan, in plan order. */
  readonly cells: readonly WeekPersonCell[];
}

const personIdOf = ({ personId, id }: FilledPositionPerson): string =>
  personId ?? id;

const asWeekPerson = (
  id: string,
  {
    name,
    photoThumbnailUrl,
  }: Pick<WeekPerson, "name"> & {
    readonly photoThumbnailUrl?: string | null;
  }
): WeekPerson => ({
  id,
  name,
  initials: getInitials(name),
  photoThumbnailUrl: photoThumbnailUrl ?? null,
});

/** Everyone scheduled on one plan, with each place they serve. */
const assignmentsByPerson = (
  groups: readonly TeamPositionGroup[],
  teamId: string
): Map<string, WeekAssignment[]> => {
  const byPerson = new Map<string, WeekAssignment[]>();
  for (const group of groups) {
    for (const position of group.positions) {
      for (const person of position.filledPeople ?? []) {
        if (!isDeclinedAssignmentStatus(person.rawStatus)) {
          const id = personIdOf(person);
          byPerson.set(id, [
            ...(byPerson.get(id) ?? []),
            {
              teamName: group.teamName,
              position,
              person,
              onTeam: group.teamId === teamId,
            },
          ]);
        }
      }
    }
  }
  return byPerson;
};

/**
 * A team's people as rows with one cell per plan: everyone scheduled on it, and `members` who
 * aren't. Whoever serves most weeks comes first, so an uneven load shows.
 */
export const buildWeeksPeople = (
  teamId: string,
  plans: readonly (readonly TeamPositionGroup[] | undefined)[],
  members: readonly WeekPerson[]
): WeeksPeopleRow[] => {
  const people = new Map(members.map((person) => [person.id, person]));
  const weeks = plans.map((groups = []) => {
    const positions = groups.flatMap((group) =>
      group.teamId === teamId ? group.positions : []
    );
    const declines = positions.flatMap(
      ({ declinedPeople }) => declinedPeople ?? []
    );
    for (const person of positions.flatMap(
      ({ filledPeople }) => filledPeople ?? []
    )) {
      const id = personIdOf(person);
      if (!people.has(id)) {
        people.set(id, asWeekPerson(id, person));
      }
    }
    for (const person of declines) {
      if (!people.has(person.personId)) {
        people.set(person.personId, asWeekPerson(person.personId, person));
      }
    }
    return {
      assignments: assignmentsByPerson(groups, teamId),
      declinedIds: new Set(declines.map(({ personId }) => personId)),
    };
  });
  return [...people.values()]
    .map((person): WeeksPeopleRow => {
      const cells = weeks.map(({ assignments, declinedIds }) => {
        const mine = (assignments.get(person.id) ?? []).toSorted(
          (a, b) => Number(b.onTeam) - Number(a.onTeam)
        );
        return {
          assignments: mine,
          declined:
            declinedIds.has(person.id) && !mine.some(({ onTeam }) => onTeam),
        };
      });
      return {
        person,
        served: cells.filter(({ assignments }) => assignments.length > 0)
          .length,
        cells,
      };
    })
    .toSorted(
      (a, b) =>
        b.served - a.served || a.person.name.localeCompare(b.person.name)
    );
};

/**
 * The rows in the order they first had, so scheduling someone doesn't move another person under
 * the pointer. Anyone new comes last.
 */
export const keepOrder = (
  rows: readonly WeeksPeopleRow[],
  personIds: readonly string[] | null
): WeeksPeopleRow[] => {
  const places = new Map(personIds?.map((id, index) => [id, index]));
  const placeOf = ({ person }: WeeksPeopleRow) =>
    places.get(person.id) ?? places.size;
  return rows.toSorted((a, b) => placeOf(a) - placeOf(b));
};
