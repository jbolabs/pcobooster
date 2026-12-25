/**
 * Whether the hours someone blocked out touch a plan. Planning Center gives a blockout's exact
 * start and end, so someone away for a morning can still serve that evening.
 */
import {
  blockoutZone,
  isAllDay,
} from "@pcobooster/planning-center-models/blockouts";
import {
  formatCalendarDayInTimeZone,
  formatWallTimeInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import { blockoutCoversPlanSortInstant } from "@pcobooster/planning-center-models/calendar-day";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import type { PlanTime } from "@pcobooster/planning-center-models/types";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface BlockedTime {
  startsAt: Date;
  endsAt: Date;
  /** The zone a whole-day blockout runs midnight to midnight in. */
  timeZone: string | null;
}

/** How long someone is away around a plan. */
export interface TimeAway {
  /** "8:00 AM to 12:00 PM", "from 5:00 PM", "until 10:00 AM", or null for the whole day. */
  readonly hours: string | null;
}

export type MeetingTime = Pick<PlanTime, "id" | "startsAt" | "endsAt">;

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

/** The plan's services, and its rehearsals on the same days. Empty until it has a service. */
export const meetingTimes = (
  times: readonly PlanTime[],
  planDate: Date,
  orgTimeZone: string
): PlanTime[] => {
  const days = serviceDays(times, planDate, orgTimeZone);
  return serviceTimesOf(times).length === 0
    ? []
    : times.filter(
        ({ timeType, startsAt }) =>
          timeType === "service" ||
          (timeType === "rehearsal" &&
            days.has(formatCalendarDayInTimeZone(startsAt, orgTimeZone)))
      );
};

const overlaps = (
  { startsAt, endsAt }: BlockedTime,
  meeting: MeetingTime
): boolean =>
  startsAt.getTime() <= meeting.startsAt.getTime()
    ? endsAt.getTime() > meeting.startsAt.getTime()
    : startsAt.getTime() < (meeting.endsAt ?? meeting.startsAt).getTime();

/** The blocked part of the day `instant` falls on; null when that is all of it. */
const blockedHours = (
  blocked: BlockedTime,
  instant: Date,
  orgTimeZone: string
): string | null => {
  if (isAllDay(blocked, blockoutZone(blocked, orgTimeZone))) {
    return null;
  }
  const day = formatCalendarDayInTimeZone(instant, orgTimeZone);
  const start = formatWallTimeInTimeZone(blocked.startsAt, orgTimeZone);
  const end = formatWallTimeInTimeZone(blocked.endsAt, orgTimeZone);
  const from =
    start.dateKey === day && start.timeValue !== "00:00"
      ? formatTimeOfDay(blocked.startsAt, orgTimeZone)
      : null;
  const until =
    end.dateKey === day && end.timeValue !== "23:59"
      ? formatTimeOfDay(blocked.endsAt, orgTimeZone)
      : null;
  if (from === null) {
    return until === null ? null : `until ${until}`;
  }
  return until === null ? `from ${from}` : `${from} to ${until}`;
};

/**
 * How someone is away for these times, or null when nothing they blocked touches one. Without
 * times, anything blocked on the plan's day counts.
 */
export const timeAway = (
  blocked: readonly BlockedTime[],
  {
    meetings,
    planDate,
    orgTimeZone,
  }: {
    readonly meetings: readonly MeetingTime[];
    readonly planDate: Date;
    readonly orgTimeZone: string;
  }
): TimeAway | null => {
  const hours = blocked.flatMap((time) => {
    if (meetings.length === 0) {
      const timeZone = blockoutZone(time, orgTimeZone);
      return blockoutCoversPlanSortInstant(planDate, { ...time, timeZone })
        ? [blockedHours(time, planDate, orgTimeZone)]
        : [];
    }
    return meetings.flatMap((meeting) =>
      overlaps(time, meeting)
        ? [blockedHours(time, meeting.startsAt, orgTimeZone)]
        : []
    );
  });
  if (hours.length === 0) {
    return null;
  }
  return {
    hours: hours.includes(null) ? null : [...new Set(hours)].join(" and "),
  };
};

/** The instants to read blockouts between, so every one that can touch these plans is found. */
export const blockedTimesWindow = (
  plans: readonly {
    readonly planDate: Date;
    readonly times: readonly PlanTime[];
  }[]
): { from: string; to: string } | null => {
  const instants = plans.flatMap(({ planDate, times }) => [
    planDate.getTime(),
    ...times.flatMap(({ startsAt, endsAt }) => [
      startsAt.getTime(),
      (endsAt ?? startsAt).getTime(),
    ]),
  ]);
  // A plan without times goes by its whole day, which can start or end a day away.
  return instants.length === 0
    ? null
    : {
        from: new Date(Math.min(...instants) - DAY_MS).toISOString(),
        to: new Date(Math.max(...instants) + DAY_MS).toISOString(),
      };
};

/** Everyone away for a plan, in the order given. */
export const peopleAway = <Person extends { readonly id: string }>(
  people: readonly Person[],
  blockedByPersonId: ReadonlyMap<string, readonly BlockedTime[]>,
  plan: {
    readonly meetings: readonly MeetingTime[];
    readonly planDate: Date;
    readonly orgTimeZone: string;
  }
): { person: Person; away: TimeAway }[] =>
  people.flatMap((person) => {
    const away = timeAway(blockedByPersonId.get(person.id) ?? [], plan);
    return away === null ? [] : [{ person, away }];
  });
