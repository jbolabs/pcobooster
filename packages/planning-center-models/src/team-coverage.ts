import {
  formatCalendarDateLabel,
  orgCalendarDaysRefMinusItem,
} from "@pcobooster/planning-center-models/calendar";

/** Serving a position this recently means a leader can count on them for it. */
export const ACTIVE_DAYS = 90;

/** A team position and the people assigned to it by name. */
export interface AssignedPosition {
  readonly id: string;
  readonly name: string;
  /** Planning Center fills it from tags, so nobody is assigned by name. */
  readonly filledByTags: boolean;
  readonly people: readonly {
    readonly personId: string;
    /** The org `YYYY-MM-DD` they were given the position. */
    readonly assignedOn: string | null;
  }[];
}

/** Someone on the team, and what they served; `member` is null until their schedule loads. */
export interface CoverageRow<Person extends { readonly id: string }> {
  readonly person: Person;
  readonly member: {
    readonly servedPositions: readonly {
      readonly teamId: string;
      readonly positionName: string;
      readonly lastServedOn: string;
    }[];
  } | null;
}

export interface PositionPerson<Person> {
  person: Person;
  /** The last org day they served this position in the last 180 days. */
  lastServedOn: string | null;
  /** The org day they were given the position; null when they only served it. */
  assignedOn: string | null;
  /** They served this position in the last `ACTIVE_DAYS`. */
  active: boolean;
}

/**
 * How many people a position can count on: `single` breaks with one absence, `idle` has not been
 * served lately, and `loading` waits for someone's schedule.
 */
export type PositionDepth = "single" | "covered" | "idle" | "loading";

export interface PositionCoverage<Person> {
  id: string;
  name: string;
  depth: PositionDepth;
  activeCount: number;
  /** Planning Center fills it from tags, so nobody is assigned by name. */
  filledByTags: boolean;
  /** Active people first, the latest to serve leading; then everyone else assigned. */
  people: PositionPerson<Person>[];
}

const DEPTH_ORDER: Record<PositionDepth, number> = {
  single: 0,
  covered: 1,
  loading: 2,
  idle: 3,
};

const positionKey = (name: string) => name.trim().toLowerCase();

const positionDepth = (
  activeCount: number,
  loading: boolean
): PositionDepth => {
  if (loading) {
    return "loading";
  }
  if (activeCount === 0) {
    return "idle";
  }
  return activeCount === 1 ? "single" : "covered";
};

/**
 * Who a team can count on for each position: the people assigned to it, plus anyone who served
 * it lately without being assigned. Positions one absence would leave empty come first.
 */
export const computeTeamCoverage = <Person extends { readonly id: string }>(
  teamId: string,
  positions: readonly AssignedPosition[],
  teamRows: readonly CoverageRow<Person>[],
  todayKey: string
): PositionCoverage<Person>[] => {
  // A substitute's schedule can add to any position, so none is settled before every row is.
  const loading = teamRows.some((row) => row.member === null);
  return positions
    .map((position) => {
      const assignedOnById = new Map(
        position.people.map(({ personId, assignedOn }) => [
          personId,
          assignedOn,
        ])
      );
      const people = teamRows
        .flatMap(({ person, member }): PositionPerson<Person>[] => {
          const lastServedOn =
            member?.servedPositions.find(
              (served) =>
                served.teamId === teamId &&
                positionKey(served.positionName) === positionKey(position.name)
            )?.lastServedOn ?? null;
          const active =
            lastServedOn !== null &&
            orgCalendarDaysRefMinusItem(lastServedOn, todayKey) <= ACTIVE_DAYS;
          return active || assignedOnById.has(person.id)
            ? [
                {
                  person,
                  lastServedOn,
                  assignedOn: assignedOnById.get(person.id) ?? null,
                  active,
                },
              ]
            : [];
        })
        .toSorted((a, b) =>
          (b.lastServedOn ?? "").localeCompare(a.lastServedOn ?? "")
        );
      const activeCount = people.filter(({ active }) => active).length;
      return {
        id: position.id,
        name: position.name,
        depth: positionDepth(activeCount, loading),
        activeCount,
        filledByTags: position.filledByTags,
        people,
      };
    })
    .toSorted(
      (a, b) =>
        DEPTH_ORDER[a.depth] - DEPTH_ORDER[b.depth] ||
        a.activeCount - b.activeCount
    );
};

/** "2 of 7 positions rest on one person." for the positions served lately. */
export const describeTeamCoverage = (
  coverage: readonly Pick<PositionCoverage<unknown>, "activeCount" | "depth">[]
): string => {
  const served = coverage.filter(({ activeCount }) => activeCount > 0);
  const single = served.filter(({ depth }) => depth === "single").length;
  if (served.length === 0) {
    return "Nobody has served in the last 90 days.";
  }
  if (single === 0) {
    return "Every position served lately has a backup.";
  }
  const positions = served.length === 1 ? "position" : "positions";
  return `${single} of ${served.length} ${positions} ${single === 1 ? "rests" : "rest"} on one person.`;
};

/** "4 people", "3 of 4 served lately" when some assigned have not, or why nobody is counted. */
export const describePositionDepth = ({
  depth,
  activeCount,
  filledByTags,
  people,
}: PositionCoverage<unknown>): string => {
  if (depth === "loading") {
    return "Loading";
  }
  if (depth === "idle") {
    if (people.length > 0) {
      return "Not served lately";
    }
    return filledByTags ? "Filled by tags" : "No one assigned";
  }
  if (activeCount < people.length) {
    return `${activeCount} of ${people.length} served lately`;
  }
  return activeCount === 1 ? "One person" : `${activeCount} people`;
};

// UTC noon on the org day: a civil-date carrier, so it is read in UTC.
const dayLabel = (dayKey: string): string =>
  formatCalendarDateLabel(new Date(`${dayKey}T12:00:00Z`), "UTC", "monthDay");

/** "Last in this position Dec 7", or that they have not lately. */
export const describePositionPerson = ({
  lastServedOn,
  assignedOn,
}: Pick<PositionPerson<unknown>, "lastServedOn" | "assignedOn">): string => {
  if (lastServedOn !== null) {
    return `Last in this position ${dayLabel(lastServedOn)}`;
  }
  return assignedOn === null
    ? "Not in the last 6 months"
    : `Not in the last 6 months. Assigned ${dayLabel(assignedOn)}.`;
};
