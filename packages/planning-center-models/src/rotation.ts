/**
 * Teams that take turns: which earlier plan had the team whose turn it is, for churches that
 * rotate every few weeks or by the Sunday of the month.
 */
import { addCalendarDaysToDayKey } from "@pcobooster/planning-center-models/calendar";
import type { DatedPlan } from "@pcobooster/planning-center-models/new-plan";

/** How often the same team comes round: every so many weeks, or on the same week of the month. */
export const ROTATIONS = ["2", "3", "4", "5", "month"] as const;
export type Rotation = (typeof ROTATIONS)[number];

const DAYS_IN_WEEK = 7;
const WEEK_MS = DAYS_IN_WEEK * 86_400_000;
/** A month's fifth Sunday can be thirteen weeks after the last one, and a turn can be missed. */
export const ROTATION_REACH_WEEKS = 14;

/** 1 for a month's first Sunday, 2 for its second. */
const weekOfMonth = (day: string): number =>
  Math.ceil(Number(day.slice(8)) / DAYS_IN_WEEK);

/** How far apart two plans' start times are, on days `weeks` apart. */
const startsApart = (a: DatedPlan, b: DatedPlan, weeks: number): number =>
  Math.abs(
    (a.plan.sortDate?.getTime() ?? 0) -
      (b.plan.sortDate?.getTime() ?? 0) -
      weeks * WEEK_MS
  );

/**
 * The latest of `pastPlans` with the team whose turn it is on `coming`. A day without a plan is
 * passed over for the turn before it. Null when none is near enough.
 */
export const rotationSource = (
  coming: DatedPlan,
  pastPlans: readonly DatedPlan[],
  rotation: Rotation,
  /** Weeks to look back; more for a day far ahead, whose last turns haven't happened yet. */
  reachWeeks = ROTATION_REACH_WEEKS
): DatedPlan | null => {
  for (let weeks = 1; weeks <= reachWeeks; weeks += 1) {
    const day = addCalendarDaysToDayKey(coming.day, -weeks * DAYS_IN_WEEK);
    const isTheirTurn =
      rotation === "month"
        ? weekOfMonth(day) === weekOfMonth(coming.day)
        : weeks % Number(rotation) === 0;
    const [source] = isTheirTurn
      ? pastPlans
          .filter((past) => past.day === day)
          .toSorted(
            (a, b) =>
              startsApart(coming, a, weeks) - startsApart(coming, b, weeks)
          )
      : [];
    if (source !== undefined) {
      return source;
    }
  }
  return null;
};
