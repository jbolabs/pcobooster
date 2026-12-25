import type { CreatePlanInput } from "@pcobooster/contracts/http/catalog";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";

/** What a new plan is copied from; null for a blank one. */
export type PlanSource = NonNullable<CreatePlanInput["source"]> | null;

export const sameSource = (left: PlanSource, right: PlanSource): boolean =>
  left?.kind === right?.kind && left?.id === right?.id;

const noon = (day: string): Date => new Date(`${day}T12:00:00Z`);

/** "Apr 5, 2026" for a calendar day (YYYY-MM-DD). */
export const planDayLabel = (day: string): string =>
  formatCalendarDateLabel(noon(day), "UTC", "monthDayYear");

/** "Mar 7, Mar 14, Mar 21" for several calendar days. */
export const planDaysLabel = (days: readonly string[]): string =>
  days
    .map((day) => formatCalendarDateLabel(noon(day), "UTC", "monthDay"))
    .join(", ");
