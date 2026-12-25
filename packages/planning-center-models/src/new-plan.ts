/**
 * Starting a plan from an earlier one: the church occasion a day falls on, which past plans to
 * offer first for a date, and the day a new plan most likely wants.
 */
import {
  addCalendarDaysToDayKey,
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import { matchesSearchText } from "@pcobooster/planning-center-models/search-text";
import { formatPlanDetail } from "@pcobooster/planning-center-models/service-plans";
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

/** What the plan was called, or the occasion it fell on; null for an untitled ordinary day. */
export const datedPlanLabel = ({ plan, day }: DatedPlan): string | null =>
  formatPlanDetail({
    planTitle: plan.title,
    seriesTitle: plan.seriesTitle ?? null,
  }) ?? churchOccasion(day);

/** Easter moves by up to five weeks, so last year's can be this many days back. */
const OCCASION_REACH_DAYS = 400;

/**
 * Whether plans read back to the oldest of `plannedDays` would include last year's service for
 * `dayKey`. True with no plans at all: there is nothing earlier to read.
 */
export const reachesLastYear = (
  plannedDays: readonly string[],
  dayKey: string
): boolean => {
  const [oldestDay] = plannedDays.toSorted();
  return (
    oldestDay === undefined ||
    oldestDay <= addCalendarDaysToDayKey(dayKey, -OCCASION_REACH_DAYS)
  );
};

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

/**
 * The past plans whose team is worth bringing to `dayKey`. Teams change over a year, so an
 * ordinary day starts from the most recent one, and an occasion from the last time it came round.
 */
export const suggestTeamSources = (
  pastPlans: readonly DatedPlan[],
  dayKey: string
): PlanSuggestion[] => {
  const suggestions = suggestPlanSources(pastPlans, dayKey);
  return churchOccasion(dayKey) === null
    ? suggestions.toReversed()
    : suggestions;
};

/**
 * The past plan that new ones on `count` days from `dayKey` start from unless another is
 * chosen. An occasion fits only the first of several days, so those start from the most recent.
 */
export const defaultPlanSource = (
  pastPlans: readonly DatedPlan[],
  dayKey: string,
  count: number
): DatedPlan | undefined =>
  suggestPlanSources(pastPlans, dayKey).at(count > 1 ? -1 : 0);

/** Whether every word of `search` is in the plan's titles, date, or occasion. */
export const matchesPlanSearch = (
  { plan, day }: DatedPlan,
  search: string
): boolean =>
  matchesSearchText(
    search,
    plan.title,
    plan.seriesTitle ?? "",
    churchOccasion(day) ?? "",
    formatCalendarDateLabel(
      new Date(`${day}T12:00:00Z`),
      "UTC",
      "weekdayMonthDayYear"
    )
  );

/** The value that appears most often, the first of them on a tie. */
const mostCommon = (values: readonly number[]): number | undefined => {
  const counts = new Map<number, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].toSorted(([, left], [, right]) => right - left)[0]?.[0];
};

/** Gaps of four or five weeks are a monthly service, such as every first Sunday. */
const MONTHLY_SHORT_GAP = 28;
const MONTHLY_GAPS: ReadonlySet<number> = new Set([MONTHLY_SHORT_GAP, 35]);
const LAST_WEEK_START = 28;
/** A longer gap is a rhythm only once it repeats; until then it is just two one-off events. */
const LONGEST_SINGLE_GAP = 35;

/** The same weekday of the next month: first Sunday to first Sunday, last to last. */
const sameWeekdayNextMonth = (day: string): string => {
  const next = addCalendarDaysToDayKey(day, MONTHLY_SHORT_GAP);
  const date = Number(day.slice(8));
  const nextDate = Number(next.slice(8));
  const nextIsWeekEarly =
    date > LAST_WEEK_START
      ? addCalendarDaysToDayKey(next, DAYS_IN_WEEK).slice(0, 7) ===
        next.slice(0, 7)
      : Math.ceil(nextDate / DAYS_IN_WEEK) !== Math.ceil(date / DAYS_IN_WEEK);
  return nextIsWeekEarly ? addCalendarDaysToDayKey(next, DAYS_IN_WEEK) : next;
};

interface PlanRhythm {
  /** The plans on the service's usual weekday, earliest first. */
  readonly regularDays: readonly string[];
  /** The day the service would next be held after a given one. */
  readonly after: (day: string) => string;
}

const planRhythm = (plannedDays: readonly string[]): PlanRhythm => {
  const days = [...new Set(plannedDays)].toSorted();
  const usualWeekday = mostCommon(
    days.toReversed().map((day) => dayNumber(day) % DAYS_IN_WEEK)
  );
  const regularDays = days.filter(
    (day) => dayNumber(day) % DAYS_IN_WEEK === usualWeekday
  );
  const gaps = regularDays
    .slice(1)
    .map((day, index) => dayNumber(day) - dayNumber(regularDays[index] ?? day));
  const step =
    mostCommon(
      gaps.filter(
        (gap, index) => gap <= LONGEST_SINGLE_GAP || gaps.indexOf(gap) !== index
      )
    ) ?? DAYS_IN_WEEK;
  return {
    regularDays,
    after: MONTHLY_GAPS.has(step)
      ? sameWeekdayNextMonth
      : (day) => addCalendarDaysToDayKey(day, step),
  };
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
  const { regularDays, after } = planRhythm(plannedDays);
  for (const [index, day] of regularDays.entries()) {
    const following = regularDays[index + 1];
    if (following !== undefined && following < todayKey) {
      continue;
    }
    let next = after(day);
    while (next < todayKey) {
      next = after(next);
    }
    if (following === undefined || after(next) <= following) {
      return next;
    }
  }
  return todayKey;
};

/**
 * `count` days for new plans, from `firstDay` on in the service's own rhythm, passing over days
 * that already have a plan. The first day is kept even when it has one: the person chose it.
 */
export const repeatPlanDays = (
  plannedDays: readonly string[],
  firstDay: string,
  count: number
): string[] => {
  const { after } = planRhythm(plannedDays);
  const planned = new Set(plannedDays);
  const days = [firstDay];
  let next = after(firstDay);
  while (days.length < count) {
    if (!planned.has(next)) {
      days.push(next);
    }
    next = after(next);
  }
  return days;
};
