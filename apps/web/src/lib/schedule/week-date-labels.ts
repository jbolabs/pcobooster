import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";

/** Each plan's day, with its time when another of the plans is on the same day. */
export const weekDateLabels = (
  dateKeys: readonly string[],
  orgTimeZone: string,
  style: "weekdayMonthDay" | "monthDay" = "weekdayMonthDay"
): string[] => {
  const days = dateKeys.map((dateKey) =>
    formatCalendarDayInTimeZone(new Date(dateKey), orgTimeZone)
  );
  return dateKeys.map((dateKey, index) => {
    const instant = new Date(dateKey);
    const label = formatCalendarDateLabel(instant, orgTimeZone, style);
    const isShared =
      days.indexOf(days[index]) !== days.lastIndexOf(days[index]);
    return isShared
      ? `${label}, ${formatTimeOfDay(instant, orgTimeZone)}`
      : label;
  });
};
