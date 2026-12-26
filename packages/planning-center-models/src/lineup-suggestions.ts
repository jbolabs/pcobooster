import { isDeclinedAssignmentStatus } from "@pcobooster/planning-center-models/candidate-frequency";
import { compareByRecommendation } from "@pcobooster/planning-center-models/candidate-scoring";
import { isUnavailableForPosition } from "@pcobooster/planning-center-models/scheduling-preferences";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";

/** One open seat on a plan. A position that needs two people has two seats. */
export interface OpenSeat {
  key: string;
  /** Everyone on the position's roster, scored for this plan. */
  people: readonly PersonWithAvailability[];
}

/** Who is suggested for each seat, by seat key; null leaves the seat open. */
export type SuggestedLineup = ReadonlyMap<string, string | null>;

/** Who had a seat on an earlier plan. */
export interface EarlierPerson {
  id: string;
  name: string;
  /** Positions they are already on, all of which they had together with this one before. */
  alsoOn?: readonly string[];
}

/** Who had each seat on an earlier plan, by seat key. */
export type EarlierTeam = ReadonlyMap<string, EarlierPerson>;

const declinedPlan = (
  person: PersonWithAvailability,
  planId: string
): boolean =>
  person.isDeclinedForSelectedPlanPosition === true ||
  (person.serviceHistory ?? []).some(
    (item) => item.planId === planId && isDeclinedAssignmentStatus(item.status)
  );

const isAvailable = (person: PersonWithAvailability): boolean =>
  person.availability === "available" && !person.archived;

const isOnPlan = (person: PersonWithAvailability): boolean =>
  person.isScheduledForSelectedPlanPosition === true ||
  (person.selectedPlanAssignmentLabels ?? []).length > 0;

/** Whether someone already on the plan can be suggested for a seat too. */
type CanTakeSecondSeat = (seatKey: string, personId: string) => boolean;

/** Allows the seats someone had on the earlier team together with the ones they are on now. */
export const secondSeatsOf =
  (earlierTeam: EarlierTeam): CanTakeSecondSeat =>
  (seatKey, personId) => {
    const earlier = earlierTeam.get(seatKey);
    return earlier?.id === personId && earlier.alsoOn !== undefined;
  };

const oneSeatEach: CanTakeSecondSeat = () => false;

/**
 * The people worth suggesting for each seat, best first. Leaves out anyone blocked, already on
 * the plan in any position unless they can take a second seat, who declined it, or who marked the
 * position Unavailable.
 */
export const suggestablePeople = (
  seats: readonly OpenSeat[],
  planId: string,
  canTakeSecondSeat: CanTakeSecondSeat = oneSeatEach
): Map<string, PersonWithAvailability[]> => {
  const declined = new Set<string>();
  for (const { people } of seats) {
    for (const person of people) {
      if (declinedPlan(person, planId)) {
        declined.add(person.id);
      }
    }
  }
  return new Map(
    seats.map(({ key, people }) => [
      key,
      people
        .filter(
          (person) =>
            isAvailable(person) &&
            (!isOnPlan(person) || canTakeSecondSeat(key, person.id)) &&
            !declined.has(person.id) &&
            !isUnavailableForPosition(person.schedulingPreferences)
        )
        .toSorted(compareByRecommendation),
    ])
  );
};

/** Leaving a seat open costs more than any set of people could, so seats fill first. */
const OPEN_SEAT_COST = 1e9;
const IMPOSSIBLE_COST = 1e12;
/** Scores come first; a person's place in the position's list only breaks ties. */
const SCORE_WEIGHT = 1000;

type CostOf = (row: number, column: number) => number;

const zeros = (length: number): number[] => Array.from({ length }, () => 0);
const at = (values: readonly number[], index: number): number =>
  values[index] ?? 0;

/** Rows and columns count from 1; 0 is the starting point of each search. */
interface Matching {
  rowOfColumn: number[];
  rowPotential: number[];
  columnPotential: number[];
}

/** Gives one more row a column, moving earlier rows to other columns where that costs less. */
const addRow = (
  row: number,
  { rowOfColumn, rowPotential, columnPotential }: Matching,
  cost: CostOf
): void => {
  const size = rowOfColumn.length;
  const slack = Array.from({ length: size }, () => Number.POSITIVE_INFINITY);
  const cameFrom = zeros(size);
  const open = new Set(rowOfColumn.keys());
  const visited: number[] = [];
  let column = 0;
  rowOfColumn[0] = row;
  while (at(rowOfColumn, column) !== 0) {
    open.delete(column);
    visited.push(column);
    const current = at(rowOfColumn, column);
    let nearest = 0;
    for (const next of open) {
      const reduced =
        cost(current - 1, next - 1) -
        at(rowPotential, current) -
        at(columnPotential, next);
      if (reduced < at(slack, next)) {
        slack[next] = reduced;
        cameFrom[next] = column;
      }
      if (nearest === 0 || at(slack, next) < at(slack, nearest)) {
        nearest = next;
      }
    }
    const step = at(slack, nearest);
    for (const seen of visited) {
      const seenRow = at(rowOfColumn, seen);
      rowPotential[seenRow] = at(rowPotential, seenRow) + step;
      columnPotential[seen] = at(columnPotential, seen) - step;
    }
    for (const next of open) {
      slack[next] = at(slack, next) - step;
    }
    column = nearest;
  }
  while (column !== 0) {
    const previous = at(cameFrom, column);
    rowOfColumn[column] = at(rowOfColumn, previous);
    column = previous;
  }
};

/**
 * Gives every row its own column at the lowest total cost (the Hungarian algorithm). Needs at
 * least as many columns as rows. Returns each row's column.
 */
const assignRows = (
  rowCount: number,
  columnCount: number,
  cost: CostOf
): number[] => {
  const matching: Matching = {
    rowOfColumn: zeros(columnCount + 1),
    rowPotential: zeros(rowCount + 1),
    columnPotential: zeros(columnCount + 1),
  };
  for (let row = 1; row <= rowCount; row += 1) {
    addRow(row, matching, cost);
  }
  const columnOfRow = zeros(rowCount);
  for (const [column, row] of matching.rowOfColumn.entries()) {
    if (column > 0 && row > 0) {
      columnOfRow[row - 1] = column - 1;
    }
  }
  return columnOfRow;
};

/**
 * The best lineup for the open seats: as many filled as possible, then the best people overall,
 * with nobody in two seats. Someone who is the only choice for one seat goes there even when
 * they would rank first for another.
 */
export const suggestLineup = (
  suggestable: ReadonlyMap<string, readonly PersonWithAvailability[]>
): SuggestedLineup => {
  const seats = [...suggestable];
  const personIds = [
    ...new Set(seats.flatMap(([, people]) => people.map(({ id }) => id))),
  ];
  const costs = seats.map(
    ([, people]) =>
      new Map(
        people.map((person, rank) => [
          person.id,
          -(person.recommendationScore ?? 0) * SCORE_WEIGHT + rank,
        ])
      )
  );
  // After the people comes one column per seat that leaves it open.
  const columns = assignRows(
    seats.length,
    personIds.length + seats.length,
    (row, column) => {
      const personId = personIds[column];
      return personId === undefined
        ? OPEN_SEAT_COST
        : (costs[row]?.get(personId) ?? IMPOSSIBLE_COST);
    }
  );
  return new Map(
    seats.map(([key], row) => [key, personIds[columns[row] ?? -1] ?? null])
  );
};

/**
 * An earlier plan's team on a new date: everyone who can be suggested again keeps their seat, or
 * every seat they had, and the best people left fill the others.
 */
export const keepEarlierTeam = (
  suggestable: ReadonlyMap<string, readonly PersonWithAvailability[]>,
  earlierTeam: EarlierTeam
): SuggestedLineup => {
  const kept = new Map<string, string>();
  const keptIds = new Set<string>();
  for (const [key, people] of suggestable) {
    const earlierId = earlierTeam.get(key)?.id;
    if (earlierId !== undefined && people.some(({ id }) => id === earlierId)) {
      kept.set(key, earlierId);
      keptIds.add(earlierId);
    }
  }
  const others = suggestLineup(
    new Map(
      [...suggestable].flatMap(([key, people]) =>
        kept.has(key)
          ? []
          : [[key, people.filter(({ id }) => !keptIds.has(id))] as const]
      )
    )
  );
  return new Map(
    [...suggestable.keys()].map((key) => [
      key,
      kept.get(key) ?? others.get(key) ?? null,
    ])
  );
};

/**
 * Puts a chosen person (or nobody) in one seat and leaves the rest alone. When they were
 * suggested for another seat, that one goes to the best person still free, unless they had both on
 * the earlier team.
 */
export const chooseForSeat = (
  lineup: SuggestedLineup,
  suggestable: ReadonlyMap<string, readonly PersonWithAvailability[]>,
  seatKey: string,
  personId: string | null,
  earlierTeam?: EarlierTeam
): SuggestedLineup => {
  const next = new Map(lineup);
  next.set(seatKey, personId);
  if (personId === null) {
    return next;
  }
  const hadSeat = (key: string) => earlierTeam?.get(key)?.id === personId;
  for (const [key, current] of lineup) {
    if (
      key !== seatKey &&
      current === personId &&
      !(hadSeat(seatKey) && hadSeat(key))
    ) {
      const taken = new Set(next.values());
      const replacement = suggestable
        .get(key)
        ?.find(({ id }) => !taken.has(id));
      next.set(key, replacement?.id ?? null);
    }
  }
  return next;
};
