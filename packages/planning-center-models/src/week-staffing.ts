import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";

import { summarizeStaffing } from "./plan-overview";

/** Rosters are read for the plans someone can still act on this week. */
const WEEK_DAYS = 7;
/** Each roster is a few Planning Center requests, so a church with many services stays in budget. */
const MAX_PLANS = 6;

/** The next week's plans whose staffing the agenda shows, soonest first. */
export const weekPlans = (
  rows: readonly ServicePlanRow[],
  timeZone: string,
  /** The organization's day, as `2026-10-01`. */
  today: string
): ServicePlanRow[] => {
  const last = addCalendarDaysToDayKey(today, WEEK_DAYS);
  return rows
    .filter((row) => {
      const day = formatCalendarDayInTimeZone(row.sortDate, timeZone);
      return day >= today && day <= last;
    })
    .slice(0, MAX_PLANS);
};

export interface StaffingNeed {
  readonly kind: "declined" | "open" | "pending";
  readonly label: string;
  readonly tone: "declined" | "pending";
}

const isDecline = (rawStatus: string): boolean => {
  const raw = rawStatus.trim().toLowerCase();
  return raw === "d" || raw.includes("declined") || raw.includes("removed");
};

const declinedCount = (groups: readonly TeamPositionGroup[]): number =>
  groups
    .flatMap(({ positions }) => positions)
    .reduce(
      (count, { declinedPeople = [], filledPeople = [] }) =>
        count +
        declinedPeople.length +
        filledPeople.filter(({ rawStatus }) => isDecline(rawStatus)).length,
      0
    );

/**
 * The one thing a plan needs most: someone who said no, then open spots, then answers, counted
 * as the plan's Overview counts them. A decline is news; many churches leave some spots open
 * every week. Null when it's set.
 */
export const staffingNeed = (
  groups: readonly TeamPositionGroup[]
): StaffingNeed | null => {
  const declined = declinedCount(groups);
  if (declined > 0) {
    return {
      kind: "declined",
      label: `${declined} declined`,
      tone: "declined",
    };
  }
  const { open, unanswered } = summarizeStaffing(groups);
  if (open > 0) {
    return { kind: "open", label: `${open} open`, tone: "declined" };
  }
  return unanswered > 0
    ? { kind: "pending", label: `${unanswered} pending`, tone: "pending" }
    : null;
};
