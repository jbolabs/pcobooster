import type { TradedWeek } from "@pcobooster/planning-center-models/week-trades";

import type { WeekPlan } from "@/hooks/use-weeks";
import { isUpcoming } from "@/lib/schedule/upcoming";

export type TradableWeeks = readonly [TradedWeek, TradedWeek, ...TradedWeek[]];

export const NO_ONE_AWAY: ReadonlySet<string> = new Set();

/** The weeks ahead that can trade; null when there aren’t two. */
export const weeksToTrade = (
  weeks: readonly WeekPlan[]
): TradableWeeks | null => {
  const [first, second, ...rest] = weeks.flatMap(
    ({ plan, dateKey, groups }): TradedWeek[] =>
      groups !== undefined && isUpcoming(dateKey)
        ? [{ planId: plan.id, dateKey, groups, awayIds: NO_ONE_AWAY }]
        : []
  );
  return first === undefined || second === undefined
    ? null
    : [first, second, ...rest];
};
