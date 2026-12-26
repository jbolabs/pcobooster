import {
  formatCalendarDayInTimeZone,
  orgCalendarDaysRefMinusItem,
} from "@pcobooster/planning-center-models/calendar";
import { groupEngagementDays } from "@pcobooster/planning-center-models/candidate-frequency";
import {
  formatPlanHistoryHalfRangeWeeksLabel,
  PLAN_HISTORY_HALF_RANGE_DAYS,
} from "@pcobooster/planning-center-models/schedule-constants";
import type { ServiceHistoryItem } from "@pcobooster/planning-center-models/types";

/** A calendar day someone serves on, or only rehearses on. */
export interface TirednessDay {
  /** Days from the date tiredness is measured on: negative before it, positive after. */
  offset: number;
  kind: "service" | "rehearsal";
}

export type TirednessLevel = "rested" | "busy" | "tired";

export const TIREDNESS_LABELS: Record<TirednessLevel, string> = {
  rested: "Rested",
  busy: "Busy",
  tired: "Tired",
};

const DAYS_PER_WEEK = 7;
/** What a service costs by how many weeks away it is; the closest weeks count most. */
const WEEK_WEIGHTS = [1, 0.8, 0.6, 0.4] as const;
/** Services still ahead weigh half as much as ones already served. */
const AHEAD_WEIGHT = 0.5;
const REHEARSAL_WEIGHT = 0.25;
/** One service in each of the four weeks before and after: a tiredness of 100. */
const EVERY_WEEK_LOAD =
  WEEK_WEIGHTS.reduce((total, weight) => total + weight, 0) *
  (1 + AHEAD_WEIGHT);

const BUSY_FROM = 30;
const TIRED_FROM = 60;

const dayLoad = ({ offset, kind }: TirednessDay): number => {
  const distance = Math.abs(offset);
  const week = Math.max(0, Math.ceil(distance / DAYS_PER_WEEK) - 1);
  return (
    (WEEK_WEIGHTS[week] ?? 0) *
    (offset > 0 ? AHEAD_WEIGHT : 1) *
    (kind === "rehearsal" ? REHEARSAL_WEIGHT : 1)
  );
};

/**
 * How worn out someone is likely to be on a date, 0 to 100, from the days they serve and
 * rehearse in the four weeks before and after it. It is absolute, so it compares across
 * positions and teams: 0 is nothing scheduled and 100 is serving every week, or more.
 * Pass one entry per calendar day.
 */
export const measureTiredness = (days: readonly TirednessDay[]): number => {
  const load = days.reduce((total, day) => total + dayLoad(day), 0);
  return Math.min(100, Math.round((load / EVERY_WEEK_LOAD) * 100));
};

export const tirednessLevel = (tiredness: number): TirednessLevel => {
  if (tiredness >= TIRED_FROM) {
    return "tired";
  }
  return tiredness >= BUSY_FROM ? "busy" : "rested";
};

export interface TeamTiredness {
  /** People whose schedule is known. */
  measured: number;
  tired: number;
  /** At least half of them are tired. */
  wornOut: boolean;
}

/** How many of a group are tired; people whose schedule is still loading are left out. */
export const summarizeTeamTiredness = (
  people: readonly { tiredness?: number }[]
): TeamTiredness => {
  const scores = people.flatMap(({ tiredness }) =>
    tiredness === undefined ? [] : [tiredness]
  );
  const tired = scores.filter(
    (score) => tirednessLevel(score) === "tired"
  ).length;
  return {
    measured: scores.length,
    tired,
    wornOut: tired > 0 && tired * 2 >= scores.length,
  };
};

/**
 * The days someone serves or rehearses around a plan, leaving out the plan itself so adding
 * them to it doesn't make them look more tired.
 */
export const tirednessDaysAround = (
  history: readonly ServiceHistoryItem[],
  {
    referenceDate,
    orgTimeZone,
    planId,
  }: { referenceDate: Date; orgTimeZone: string; planId?: string }
): TirednessDay[] => {
  const planDay = formatCalendarDayInTimeZone(referenceDate, orgTimeZone);
  const others = history.filter(
    (item) =>
      planId === undefined || (item.planId ?? item.sourceScheduleId) !== planId
  );
  const days: TirednessDay[] = [];
  for (const [dayKey, day] of groupEngagementDays(others, orgTimeZone)) {
    const offset = -orgCalendarDaysRefMinusItem(dayKey, planDay);
    if (Math.abs(offset) <= PLAN_HISTORY_HALF_RANGE_DAYS) {
      days.push({ offset, kind: day.service ? "service" : "rehearsal" });
    }
  }
  return days;
};

const countDays = (count: number, other = false): string =>
  `${count} ${other ? "other " : ""}day${count === 1 ? "" : "s"}`;

const before = (offset: number): boolean => offset < 0;
const after = (offset: number): boolean => offset > 0;

/** How the weeks around each reference day read: a plan's date, or today. */
const AROUND = {
  plan: {
    after: (range: string) => `in the ${range} after`,
    before: (range: string) => `in the ${range} before`,
    either: (range: string) => `in the ${range} before or after`,
    sameDay: "On another plan that day",
  },
  today: {
    after: (range: string) => `in the next ${range}`,
    before: (range: string) => `in the last ${range}`,
    either: (range: string) => `in the last or next ${range}`,
    sameDay: "On a plan today",
  },
} as const;

/** The days behind a tiredness score, as short sentences around a plan's date or today. */
export const describeTiredness = (
  days: readonly TirednessDay[],
  around: keyof typeof AROUND = "plan"
): string[] => {
  const count = (
    kind: TirednessDay["kind"],
    matches: (offset: number) => boolean
  ) => days.filter((day) => day.kind === kind && matches(day.offset)).length;
  const range = formatPlanHistoryHalfRangeWeeksLabel();
  const words = AROUND[around];
  if (days.length === 0) {
    return [`Nothing scheduled ${words.either(range)}`];
  }
  const served = count("service", before);
  const rehearsed = count("rehearsal", before);
  const serving = count("service", after);
  const rehearsing = count("rehearsal", after);
  const lines: string[] = [];
  if (served > 0) {
    lines.push(`Served ${countDays(served)} ${words.before(range)}`);
  }
  if (rehearsed > 0) {
    lines.push(
      `Rehearsed ${countDays(rehearsed, served > 0)} ${words.before(range)}`
    );
  }
  if (days.some(({ offset }) => offset === 0)) {
    lines.push(words.sameDay);
  }
  if (serving > 0) {
    lines.push(`Serving ${countDays(serving)} ${words.after(range)}`);
  }
  if (rehearsing > 0) {
    lines.push(
      `Rehearsing ${countDays(rehearsing, serving > 0)} ${words.after(range)}`
    );
  }
  return lines;
};
