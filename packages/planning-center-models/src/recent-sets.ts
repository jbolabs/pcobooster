/** The sets around today at one service type: which plans to read, and what is ahead or played. */
import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type { Plan } from "@pcobooster/planning-center-models/types";

const PAST_WINDOW_DAYS = 30;

export interface SetWindow {
  readonly startDay: string;
  readonly days: "14" | "30";
}

/** The next two weeks, then `pastWindows` stretches of 30 days going back from yesterday. */
export const setWindows = (
  todayKey: string,
  pastWindows: number
): SetWindow[] => [
  { startDay: todayKey, days: "14" },
  ...Array.from({ length: pastWindows }, (_, index) => ({
    startDay: addCalendarDaysToDayKey(
      todayKey,
      -PAST_WINDOW_DAYS * (index + 1)
    ),
    days: "30" as const,
  })),
];

export type DatedPlan = Plan & { readonly sortDate: Date };

const isDated = (plan: Plan): plan is DatedPlan => plan.sortDate !== undefined;

export interface SplitSets {
  readonly upcoming: readonly DatedPlan[];
  readonly past: readonly DatedPlan[];
}

/**
 * Plans split at today: what's coming up soonest first, then what was played latest first. A
 * plan stays in "coming up" for the whole of its own day.
 */
export const splitSets = (
  plans: readonly Plan[],
  todayKey: string,
  timeZone: string
): SplitSets => {
  const dated = plans
    .filter(isDated)
    .toSorted((a, b) => a.sortDate.getTime() - b.sortDate.getTime());
  const isPast = (plan: DatedPlan) =>
    formatCalendarDayInTimeZone(plan.sortDate, timeZone) < todayKey;
  return {
    upcoming: dated.filter((plan) => !isPast(plan)),
    past: dated.filter(isPast).toReversed(),
  };
};
