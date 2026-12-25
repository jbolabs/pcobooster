import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";

import type { StatusTone } from "../../design/status";
import { staffing } from "../plan/roster";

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
  readonly label: string;
  readonly tone: Extract<StatusTone, "declined" | "pending">;
}

/**
 * The one thing a plan needs most: someone who said no, then open spots, then answers. A decline
 * is news; many churches leave some spots open every week. Null when it's set.
 */
export const staffingNeed = (
  groups: readonly TeamPositionGroup[]
): StaffingNeed | null => {
  const counts = staffing(groups);
  if (counts.declined > 0) {
    return { label: `${counts.declined} declined`, tone: "declined" };
  }
  if (counts.open > 0) {
    return { label: `${counts.open} open`, tone: "declined" };
  }
  return counts.pending > 0
    ? { label: `${counts.pending} pending`, tone: "pending" }
    : null;
};
