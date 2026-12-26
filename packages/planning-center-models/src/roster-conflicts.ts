/**
 * People on a plan who may not make it: they blocked out one of their times, or another plan has
 * them at the same time. A blockout declines only unanswered requests, so someone who had already
 * accepted stays on the plan.
 */
import {
  meetingTimes,
  timeAway,
} from "@pcobooster/planning-center-models/blocked-times";
import type {
  BlockedTime,
  TimeAway,
} from "@pcobooster/planning-center-models/blocked-times";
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
  /** The hours they blocked out around their times here; null when none touch them. */
  readonly away: TimeAway | null;
  /** Other plans that have the person at a service starting when one of theirs here does. */
  readonly sameTime: readonly SameTimePlan[];
}

const serviceTimesOf = (times: readonly PlanTime[]): PlanTime[] =>
  times.filter(({ timeType }) => timeType === "service");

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

/** The times a person is on; every one of them when Planning Center lists none. */
const assignedTimes = (
  { assignedTimeIds = [], serviceTimeIds = [] }: FilledPositionPerson,
  times: readonly PlanTime[]
): readonly PlanTime[] => {
  const assigned = new Set([...assignedTimeIds, ...serviceTimeIds]);
  return assigned.size === 0
    ? times
    : times.filter(({ id }) => assigned.has(id));
};

/** Each person's times across all their positions on the plan. Declined rows don't count. */
const timesByPerson = ({
  groups,
  times,
}: PlanRoster): Map<string, Set<PlanTime>> => {
  const byPerson = new Map<string, Set<PlanTime>>();
  for (const { positions } of groups) {
    for (const person of positions.flatMap(
      ({ filledPeople }) => filledPeople ?? []
    )) {
      const { personId, rawStatus } = person;
      if (
        isNonEmptyString(personId) &&
        !isDeclinedAssignmentStatus(rawStatus)
      ) {
        const personTimes = byPerson.get(personId) ?? new Set<PlanTime>();
        for (const time of assignedTimes(person, times)) {
          personTimes.add(time);
        }
        byPerson.set(personId, personTimes);
      }
    }
  }
  return byPerson;
};

/** Service starts by person. */
const startsByPerson = (roster: PlanRoster): Map<string, Set<number>> =>
  new Map(
    [...timesByPerson(roster)].map(([personId, times]) => [
      personId,
      new Set(
        serviceTimesOf([...times]).map(({ startsAt }) => startsAt.getTime())
      ),
    ])
  );

interface OtherStarts {
  readonly serviceTypeName: string;
  readonly starts: ReadonlyMap<string, ReadonlySet<number>>;
}

const toOtherStarts = (other: OtherPlanRoster): OtherStarts => ({
  serviceTypeName: other.serviceTypeName,
  starts: startsByPerson(other),
});

/** The plans that have someone at a service starting at one of these times. */
const sharedStarts = (
  others: readonly OtherStarts[],
  personId: string,
  starts: ReadonlySet<number>
): SameTimePlan[] =>
  others.flatMap(({ serviceTypeName, starts: byPerson }) => {
    const shared = [...(byPerson.get(personId) ?? [])].filter((start) =>
      starts.has(start)
    );
    return shared.length === 0
      ? []
      : [{ serviceTypeName, startsAt: new Date(Math.min(...shared)) }];
  });

/** Where someone who isn't on a plan already serves during any of its services. */
export const servingElsewhere = (
  personId: string,
  times: readonly PlanTime[],
  otherPlans: readonly OtherPlanRoster[]
): SameTimePlan[] =>
  sharedStarts(
    otherPlans.map(toOtherStarts),
    personId,
    new Set(serviceTimesOf(times).map(({ startsAt }) => startsAt.getTime()))
  );

/** Everyone on the plan who hasn't declined, once each, in a stable order. */
export const scheduledPersonIds = (
  groups: readonly TeamPositionGroup[]
): string[] => [...timesByPerson({ groups, times: [] }).keys()].toSorted();

/** Conflicts by person id. People without one are left out. */
export const findRosterConflicts = (
  plan: PlanRoster & {
    readonly planDate: Date;
    readonly orgTimeZone: string;
  },
  {
    blockedByPersonId,
    otherPlans,
  }: {
    readonly blockedByPersonId: ReadonlyMap<string, readonly BlockedTime[]>;
    readonly otherPlans: readonly OtherPlanRoster[];
  }
): Map<string, RosterConflict> => {
  const { planDate, orgTimeZone } = plan;
  const meetings = meetingTimes(plan.times, planDate, orgTimeZone);
  const others = otherPlans.map(toOtherStarts);
  const conflicts = new Map<string, RosterConflict>();
  const startsHere = startsByPerson(plan);
  for (const [personId, times] of timesByPerson({
    groups: plan.groups,
    times: meetings,
  })) {
    const starts = startsHere.get(personId) ?? new Set<number>();
    // Someone here only for a rehearsal on another day isn't needed on the day itself.
    const away =
      meetings.length > 0 && times.size === 0
        ? null
        : timeAway(blockedByPersonId.get(personId) ?? [], {
            meetings: [...times],
            planDate,
            orgTimeZone,
          });
    const sameTime = sharedStarts(others, personId, starts);
    if (away !== null || sameTime.length > 0) {
      conflicts.set(personId, { away, sameTime });
    }
  }
  return conflicts;
};

const blockedOutLabel = ({ hours }: TimeAway): string =>
  `Blocked out ${hours ?? "that day"}`;

/** The few words that fit under a name: a blockout first. */
export const rosterConflictLabel = ({
  away,
  sameTime: [first],
}: RosterConflict): string | null => {
  if (away !== null) {
    return away.hours === null
      ? blockedOutLabel(away)
      : `Away ${away.hours.replaceAll(":00", "")}`;
  }
  return first === undefined ? null : `Also on ${first.serviceTypeName}`;
};

/** Every reason in full, one line each. */
export const describeRosterConflict = (
  { away, sameTime }: RosterConflict,
  orgTimeZone: string
): string[] => [
  ...(away === null ? [] : [blockedOutLabel(away)]),
  ...sameTime.map(
    ({ serviceTypeName, startsAt }) =>
      `Also on ${serviceTypeName} at ${formatTimeOfDay(startsAt, orgTimeZone)}`
  ),
];
