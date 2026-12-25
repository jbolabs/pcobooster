/**
 * People on a plan who may not make it: they blocked the day out, or another plan has them at
 * the same time. A blockout declines only unanswered requests, so someone who had already
 * accepted stays on the plan.
 */
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { isDeclinedAssignmentStatus } from "@pcobooster/planning-center-models/candidate-frequency";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import type {
  FilledPositionPerson,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

interface PlanRoster {
  readonly times: readonly PlanTime[];
  readonly groups: readonly TeamPositionGroup[];
}

export interface OtherPlanRoster extends PlanRoster {
  readonly serviceTypeName: string;
}

export interface SameTimePlan {
  readonly serviceTypeName: string;
  readonly startsAt: Date;
}

export interface RosterConflict {
  readonly blockedOut: boolean;
  /** Other plans that have the person at a service starting when one of theirs here does. */
  readonly sameTime: readonly SameTimePlan[];
}

const serviceTimesOf = (times: readonly PlanTime[]): PlanTime[] =>
  times.filter(({ timeType }) => timeType === "service");

/** Every calendar day the plan has a service on; its own date when it has no service times. */
export const serviceDays = (
  times: readonly PlanTime[],
  planDate: Date,
  orgTimeZone: string
): ReadonlySet<string> => {
  const starts = serviceTimesOf(times).map(({ startsAt }) => startsAt);
  return new Set(
    (starts.length === 0 ? [planDate] : starts).map((start) =>
      formatCalendarDayInTimeZone(start, orgTimeZone)
    )
  );
};

export const sharesServiceStart = (
  times: readonly PlanTime[],
  otherTimes: readonly PlanTime[]
): boolean => {
  const starts = new Set(
    serviceTimesOf(times).map(({ startsAt }) => startsAt.getTime())
  );
  return serviceTimesOf(otherTimes).some(({ startsAt }) =>
    starts.has(startsAt.getTime())
  );
};

/** The starts of the services a person is on; every service when Planning Center lists no times. */
const personServiceStarts = (
  { assignedTimeIds = [], serviceTimeIds = [] }: FilledPositionPerson,
  times: readonly PlanTime[]
): number[] => {
  const listsTimes = assignedTimeIds.length > 0 || serviceTimeIds.length > 0;
  const assigned = new Set([...assignedTimeIds, ...serviceTimeIds]);
  return serviceTimesOf(times).flatMap(({ id, startsAt }) =>
    !listsTimes || assigned.has(id) ? [startsAt.getTime()] : []
  );
};

/** Service starts by person, across all their positions on the plan. Declined rows don't count. */
const startsByPerson = ({
  groups,
  times,
}: PlanRoster): Map<string, Set<number>> => {
  const byPerson = new Map<string, Set<number>>();
  for (const { positions } of groups) {
    for (const person of positions.flatMap(
      ({ filledPeople }) => filledPeople ?? []
    )) {
      const { personId, rawStatus } = person;
      if (
        isNonEmptyString(personId) &&
        !isDeclinedAssignmentStatus(rawStatus)
      ) {
        const starts = byPerson.get(personId) ?? new Set<number>();
        for (const start of personServiceStarts(person, times)) {
          starts.add(start);
        }
        byPerson.set(personId, starts);
      }
    }
  }
  return byPerson;
};

/** Everyone on the plan who hasn't declined, once each, in a stable order. */
export const scheduledPersonIds = (
  groups: readonly TeamPositionGroup[]
): string[] => [...startsByPerson({ groups, times: [] }).keys()].toSorted();

/** Conflicts by person id. People without one are left out. */
export const findRosterConflicts = (
  plan: PlanRoster,
  {
    blockedPersonIds,
    otherPlans,
  }: {
    readonly blockedPersonIds: ReadonlySet<string>;
    readonly otherPlans: readonly OtherPlanRoster[];
  }
): Map<string, RosterConflict> => {
  const others = otherPlans.map((other) => ({
    serviceTypeName: other.serviceTypeName,
    starts: startsByPerson(other),
  }));
  const conflicts = new Map<string, RosterConflict>();
  for (const [personId, starts] of startsByPerson(plan)) {
    const blockedOut = blockedPersonIds.has(personId);
    const sameTime = others.flatMap((other): SameTimePlan[] => {
      const shared = [...(other.starts.get(personId) ?? [])].filter((start) =>
        starts.has(start)
      );
      return shared.length === 0
        ? []
        : [
            {
              serviceTypeName: other.serviceTypeName,
              startsAt: new Date(Math.min(...shared)),
            },
          ];
    });
    if (blockedOut || sameTime.length > 0) {
      conflicts.set(personId, { blockedOut, sameTime });
    }
  }
  return conflicts;
};

const BLOCKED_OUT_LABEL = "Blocked out that day";

/** The few words that fit under a name: a blockout first. */
export const rosterConflictLabel = ({
  blockedOut,
  sameTime: [first],
}: RosterConflict): string | null => {
  if (blockedOut) {
    return BLOCKED_OUT_LABEL;
  }
  return first === undefined ? null : `Also on ${first.serviceTypeName}`;
};

/** Every reason in full, one line each. */
export const describeRosterConflict = (
  { blockedOut, sameTime }: RosterConflict,
  orgTimeZone: string
): string[] => [
  ...(blockedOut ? [BLOCKED_OUT_LABEL] : []),
  ...sameTime.map(
    ({ serviceTypeName, startsAt }) =>
      `Also on ${serviceTypeName} at ${formatTimeOfDay(startsAt, orgTimeZone)}`
  ),
];
