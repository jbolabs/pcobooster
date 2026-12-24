import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";

/** "Apr 5, 2026" for a calendar day (YYYY-MM-DD). */
export const planDayLabel = (day: string): string =>
  formatCalendarDateLabel(new Date(`${day}T12:00:00Z`), "UTC", "monthDayYear");
