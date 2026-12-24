import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";

/** "Apr 5, 2026" for a calendar day (YYYY-MM-DD). */
export const planDayLabel = (day: string): string =>
  formatCalendarDateLabel(new Date(`${day}T12:00:00Z`), "UTC", "monthDayYear");

/** "Mar 7, Mar 14, Mar 21" for several calendar days. */
export const planDaysLabel = (days: readonly string[]): string =>
  days
    .map((day) =>
      formatCalendarDateLabel(new Date(`${day}T12:00:00Z`), "UTC", "monthDay")
    )
    .join(", ");
