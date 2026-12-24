import { zonedWallTimeToUtcIso } from "@pcobooster/planning-center-models/calendar";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { PCResource } from "@pcobooster/planning-center-models/types";

/** On plans and schedules, and on song schedules. */
const PLAN_DATE_ATTRIBUTES = ["sort_date", "plan_sort_date"] as const;

/**
 * Planning Center writes a plan's date as the organization's wall time labelled UTC: a 10:00
 * Pacific service is `10:00:00Z`, while its plan time's `starts_at` is the true `18:00:00Z`.
 */
const PLAN_DATE_PATTERN =
  /^(?<day>\d{4}-\d{2}-\d{2})T(?<time>\d{2}:\d{2})(?<seconds>:\d{2}(?:\.\d+)?)Z$/u;

/** Longest a response takes to carry the current time from Planning Center to here. */
const CURRENT_TIME_TOLERANCE_MS = 15_000;

/** A plan with no times is dated the moment of the request, already in true UTC. */
const isRequestTime = (value: string): boolean =>
  Math.abs(Date.now() - Date.parse(value)) <= CURRENT_TIME_TOLERANCE_MS;

const planDateToInstant = (value: string, timeZone: string): string => {
  const { day, time, seconds } = PLAN_DATE_PATTERN.exec(value)?.groups ?? {};
  return isNonEmptyString(day) &&
    isNonEmptyString(time) &&
    isNonEmptyString(seconds)
    ? zonedWallTimeToUtcIso(day, time, timeZone).replace(
        /:\d{2}\.\d{3}Z$/u,
        `${seconds}Z`
      )
    : value;
};

export const hasPlanDate = ({ attributes }: PCResource): boolean =>
  PLAN_DATE_ATTRIBUTES.some((name) => isNonEmptyString(attributes[name]));

/** Rewrites a freshly decoded resource's plan dates as true UTC instants, in place. */
export const convertPlanDates = (
  { attributes }: PCResource,
  timeZone: string
): void => {
  for (const name of PLAN_DATE_ATTRIBUTES) {
    const value = attributes[name];
    if (isNonEmptyString(value) && !isRequestTime(value)) {
      attributes[name] = planDateToInstant(value, timeZone);
    }
  }
};
