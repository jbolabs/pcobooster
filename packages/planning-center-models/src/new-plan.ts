/**
 * Starting a plan from an earlier one: the church occasion a day falls on, which past plans to
 * offer first for a date, and the day a new plan most likely wants.
 */
import {
  addCalendarDaysToDayKey,
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type { Plan } from "@pcobooster/planning-center-models/types";

const DAY_MS = 86_400_000;
const DAYS_IN_WEEK = 7;
/** 52 weeks, so a Sunday is compared with a Sunday. */
const YEAR_OF_WEEKS = 52 * DAYS_IN_WEEK;

const dayNumber = (dayKey: string): number =>
  Date.parse(`${dayKey}T00:00:00Z`) / DAY_MS;

/** Western Easter Sunday, YYYY-MM-DD (the anonymous Gregorian computus). */
export const easterDay = (year: number): string => {
  const golden = year % 19;
  const century = Math.floor(year / 100);
  const yearOfCentury = year % 100;
  const epact =
    (19 * golden +
      century -
      Math.floor(century / 4) -
      Math.floor((century - Math.floor((century + 8) / 25) + 1) / 3) +
      15) %
    30;
  const weekday =
    (32 +
      2 * (century % 4) +
      2 * Math.floor(yearOfCentury / 4) -
      epact -
      (yearOfCentury % 4)) %
    7;
  const correction = Math.floor((golden + 11 * epact + 22 * weekday) / 451);
  const marchDays = epact + weekday - 7 * correction + 114;
  const month = String(Math.floor(marchDays / 31)).padStart(2, "0");
  const day = String((marchDays % 31) + 1).padStart(2, "0");
  return `${String(year)}-${month}-${day}`;
};

const EASTER_OCCASIONS: ReadonlyMap<number, string> = new Map([
  [-7, "Palm Sunday"],
  [-3, "Maundy Thursday"],
  [-2, "Good Friday"],
  [0, "Easter"],
  [49, "Pentecost"],
]);

const FIXED_OCCASIONS: ReadonlyMap<string, string> = new Map([
  ["12-24", "Christmas Eve"],
  ["12-25", "Christmas"],
  ["12-31", "New Year’s Eve"],
]);

/** The church occasion a calendar day (YYYY-MM-DD) falls on, or null for an ordinary day. */
export const churchOccasion = (dayKey: string): string | null =>
  FIXED_OCCASIONS.get(dayKey.slice(5)) ??
  EASTER_OCCASIONS.get(
    dayNumber(dayKey) - dayNumber(easterDay(Number(dayKey.slice(0, 4))))
  ) ??
  null;

export interface PlanSuggestion extends DatedPlan {
  /** Why it is offered: "Last Easter", "A year earlier", or "Most recent". */
  readonly reason: string;
}

/** A plan with the organization's calendar day it falls on. */
export interface DatedPlan {
  readonly plan: Plan;
  readonly day: string;
}

/** The plans that have a date, latest first. */
export const datePlans = (
  plans: readonly Plan[],
  timeZone: string
): DatedPlan[] =>
  plans
    .flatMap((plan) =>
      plan.sortDate === undefined
        ? []
        : [{ plan, day: formatCalendarDayInTimeZone(plan.sortDate, timeZone) }]
    )
    .toSorted((left, right) => right.day.localeCompare(left.day));

/** The day in the same week a year before, on the same weekday. */
export const yearEarlierDay = (dayKey: string): string =>
  addCalendarDaysToDayKey(dayKey, -YEAR_OF_WEEKS);

/**
 * The past plans worth starting `dayKey` from: the last one on the same occasion, or else the
 * one from the same week a year earlier; then the most recent. A plan is offered once.
 */
export const suggestPlanSources = (
  pastPlans: readonly DatedPlan[],
  dayKey: string
): PlanSuggestion[] => {
  const earlier = pastPlans.filter(({ day }) => day < dayKey);
  const occasion = churchOccasion(dayKey);
  const yearEarlier = yearEarlierDay(dayKey);
  const match = earlier.find(({ day }) =>
    occasion === null ? day === yearEarlier : churchOccasion(day) === occasion
  );
  const [latest] = earlier;
  const suggestions: PlanSuggestion[] = [];
  if (match !== undefined) {
    suggestions.push({
      ...match,
      reason: occasion === null ? "A year earlier" : `Last ${occasion}`,
    });
  }
  if (latest !== undefined && latest.plan.id !== match?.plan.id) {
    suggestions.push({ ...latest, reason: "Most recent" });
  }
  return suggestions;
};

/** Whether every word of `search` is in the plan's titles, date, or occasion. */
export const matchesPlanSearch = (
  { plan, day }: DatedPlan,
  search: string
): boolean => {
  const text = [
    plan.title,
    plan.seriesTitle ?? "",
    churchOccasion(day) ?? "",
    formatCalendarDateLabel(
      new Date(`${day}T12:00:00Z`),
      "UTC",
      "weekdayMonthDayYear"
    ),
  ]
    .join(" ")
    .toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/u)
    .every((word) => text.includes(word));
};

/** The value that appears most often, the first of them on a tie. */
const mostCommon = (values: readonly number[]): number | undefined => {
  const counts = new Map<number, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].toSorted(([, left], [, right]) => right - left)[0]?.[0];
};

/**
 * The next open day in the service's own rhythm: its usual weekday, at its usual gap, from
 * today on. One-off days such as Christmas Eve don't shift it, and a plan already made for a
 * far-off Easter doesn't hide the open weeks before it.
 */
export const nextPlanDay = (
  plannedDays: readonly string[],
  todayKey: string
): string => {
  const days = [...new Set(plannedDays)].toSorted();
  const usualWeekday = mostCommon(
    days.toReversed().map((day) => dayNumber(day) % DAYS_IN_WEEK)
  );
  const regular = days.filter(
    (day) => dayNumber(day) % DAYS_IN_WEEK === usualWeekday
  );
  const gaps = regular
    .slice(1)
    .map((day, index) => dayNumber(day) - dayNumber(regular[index] ?? day));
  const step = mostCommon(gaps) ?? DAYS_IN_WEEK;
  for (const [index, day] of regular.entries()) {
    const following = regular[index + 1];
    if (following !== undefined && following < todayKey) {
      continue;
    }
    let next = addCalendarDaysToDayKey(day, step);
    while (next < todayKey) {
      next = addCalendarDaysToDayKey(next, step);
    }
    if (
      following === undefined ||
      addCalendarDaysToDayKey(next, step) <= following
    ) {
      return next;
    }
  }
  return todayKey;
};
