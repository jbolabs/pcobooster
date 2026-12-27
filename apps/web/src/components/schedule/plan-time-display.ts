import type { PlanTimeType } from "@pcobooster/planning-center-models/types";
import { format } from "date-fns";

export const parseCalendarDay = (value: string): Date | undefined => {
  const matchesDatePattern = /^\d{4}-\d{2}-\d{2}$/u.test(value);
  if (!matchesDatePattern) {
    return undefined;
  }

  const [year, month, day] = value.split("-").map(Number);
  const monthIndex = month - 1;

  const date = new Date(year, monthIndex, day);

  return Number.isNaN(date.getTime()) ? undefined : date;
};

export const formatCalendarDay = (date: Date): string =>
  format(date, "yyyy-MM-dd");

const formatTime12 = (timeValue: string): string => {
  const [hour, minute] = timeValue.split(":").map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) {
    return timeValue;
  }

  const period = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
};

export const timeTypeOptions: { value: PlanTimeType; label: string }[] = [
  { value: "rehearsal", label: "Rehearsal" },
  { value: "service", label: "Service" },
  { value: "other", label: "Other" },
];

interface PlanTimeRange {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
}

interface PlanTimeRangeParts {
  day: string | null;
  time: string;
}

/** The day and the hours apart, so a list can line them up. Overnight times read as one line. */
export const planTimeRangeParts = (edit: PlanTimeRange): PlanTimeRangeParts => {
  if (!edit.startDate || !edit.startTime) {
    return { day: null, time: "Set start time" };
  }

  const startDate = parseCalendarDay(edit.startDate);
  const day = startDate ? format(startDate, "EEE, MMM d") : null;
  const startTimeLabel = formatTime12(edit.startTime);
  if (!edit.endTime) {
    return { day, time: startTimeLabel };
  }

  const endTimeLabel = formatTime12(edit.endTime);
  const endDate = parseCalendarDay(edit.endDate || edit.startDate);
  const overnight = edit.endDate !== "" && edit.endDate !== edit.startDate;
  return {
    day,
    time:
      overnight && endDate
        ? `${startTimeLabel} to ${format(endDate, "EEE, MMM d")} ${endTimeLabel}`
        : `${startTimeLabel} to ${endTimeLabel}`,
  };
};

export const formatPlanTimeRangeLabel = (edit: PlanTimeRange): string => {
  const { day, time } = planTimeRangeParts(edit);
  return day === null ? time : `${day} · ${time}`;
};

interface PlanTimeClocks {
  start: string | null;
  end: string | null;
}

/** The start over the end, for a narrow list; an overnight end says its weekday. */
export const planTimeClocks = (edit: PlanTimeRange): PlanTimeClocks => {
  if (!edit.startTime) {
    return { start: null, end: null };
  }
  const start = formatTime12(edit.startTime);
  if (!edit.endTime) {
    return { start, end: null };
  }
  const end = formatTime12(edit.endTime);
  const endDate = parseCalendarDay(edit.endDate);
  return {
    start,
    end:
      endDate === undefined || edit.endDate === edit.startDate
        ? end
        : `${format(endDate, "EEE")} ${end}`,
  };
};

/** The times under the day they start on, in the order they come. */
export const planTimeDays = <Entry extends { edit: PlanTimeRange }>(
  entries: readonly Entry[]
): { day: string | null; entries: Entry[] }[] =>
  [...Map.groupBy(entries, ({ edit }) => planTimeRangeParts(edit).day)].map(
    ([day, onDay]) => ({ day, entries: onDay })
  );
