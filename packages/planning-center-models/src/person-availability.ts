/** The plans ahead someone could serve on, by what they blocked out and declined. */
import {
  meetingTimes,
  timeAway,
} from "@pcobooster/planning-center-models/blocked-times";
import {
  blockoutDayRange,
  blockoutZone,
  isAllDay,
} from "@pcobooster/planning-center-models/blockouts";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import type {
  Blockout,
  PlanTime,
} from "@pcobooster/planning-center-models/types";

/** What keeps someone from serving on a day. */
export interface DaysOff {
  readonly blockouts: readonly Blockout[];
  /** Org `YYYY-MM-DD` days they said no to. */
  readonly declinedDays: readonly string[];
}

/** The plans ahead on days they are not away for and have not declined, soonest first. */
const plansTheyCanServe = <
  Plan extends { readonly sortDate?: Date | undefined },
>(
  plans: readonly Plan[],
  { blockouts, declinedDays }: DaysOff,
  now: Date,
  orgTimeZone: string
): (Plan & { sortDate: Date })[] => {
  const declined = new Set(declinedDays);
  const blockedRanges = blockouts.map((blockout) =>
    blockoutDayRange(blockout, orgTimeZone)
  );
  return plans
    .flatMap((plan) => {
      const { sortDate } = plan;
      if (sortDate === undefined || sortDate <= now) {
        return [];
      }
      const day = formatCalendarDayInTimeZone(sortDate, orgTimeZone);
      return declined.has(day) ||
        blockedRanges.some(({ start, end }) => day >= start && day <= end)
        ? []
        : [{ ...plan, sortDate }];
    })
    .toSorted((a, b) => a.sortDate.getTime() - b.sortDate.getTime());
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** A plan someone may be free for. */
export interface PossiblePlan<Plan> {
  readonly plan: Plan & { sortDate: Date };
  /** A blockout is near it, so whether they are free depends on when it meets. */
  readonly needsTimes: boolean;
}

/**
 * The plans ahead they may be free for, soonest first. A day blocked out whole rules a plan out
 * by its date alone. Any other blockout near a plan depends on when it meets, so those plans
 * need their times read before they are offered.
 */
export const plansTheyMayServe = <
  Plan extends { readonly sortDate?: Date | undefined },
>(
  plans: readonly Plan[],
  { blockouts, declinedDays }: DaysOff,
  now: Date,
  orgTimeZone: string
): PossiblePlan<Plan>[] => {
  const wholeDays = blockouts.filter((blockout) =>
    isAllDay(blockout, blockoutZone(blockout, orgTimeZone))
  );
  return plansTheyCanServe(
    plans,
    { blockouts: wholeDays, declinedDays },
    now,
    orgTimeZone
  ).map((plan) => ({
    plan,
    // A plan's date is its first service's. Any later ones are within a week of it.
    needsTimes: blockouts.some(
      ({ startsAt, endsAt }) =>
        startsAt.getTime() < plan.sortDate.getTime() + 7 * DAY_MS &&
        endsAt.getTime() > plan.sortDate.getTime() - DAY_MS
    ),
  }));
};

/** Whether a blockout touches one of the plan's meetings, by the rule Assign uses. */
export const isAwayFor = (
  planDate: Date,
  times: readonly PlanTime[],
  blockouts: readonly Blockout[],
  orgTimeZone: string
): boolean =>
  timeAway(
    blockouts.map((blockout) => ({
      ...blockout,
      timeZone: blockout.timeZone ?? null,
    })),
    {
      meetings: meetingTimes(times, planDate, orgTimeZone),
      planDate,
      orgTimeZone,
    }
  ) !== null;

/** The soonest possible plans, up to the first they are free for whatever its times. */
export const plansUntilFree = <Plan>(
  possible: readonly PossiblePlan<Plan>[]
): PossiblePlan<Plan>[] => {
  const free = possible.findIndex(({ needsTimes }) => !needsTimes);
  return possible.slice(0, free === -1 ? possible.length : free + 1);
};

/**
 * The soonest plan someone is free for: null without one, undefined while an earlier plan's
 * times are still unread.
 */
export const nextOpenPlan = <Plan>(
  possible: readonly (PossiblePlan<Plan> & {
    readonly times: readonly PlanTime[] | undefined;
  })[],
  blockouts: readonly Blockout[],
  orgTimeZone: string
): (Plan & { sortDate: Date }) | null | undefined => {
  for (const { plan, needsTimes, times } of possible) {
    if (!needsTimes) {
      return plan;
    }
    if (times === undefined) {
      return undefined;
    }
    if (!isAwayFor(plan.sortDate, times, blockouts, orgTimeZone)) {
      return plan;
    }
  }
  return null;
};
