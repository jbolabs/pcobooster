/** How a person's blockouts read in a list and on a month, on web and iOS. */
import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
  formatWallTimeInTimeZone,
  orgCalendarDaysRefMinusItem,
} from "@pcobooster/planning-center-models/calendar";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import type { Blockout } from "@pcobooster/planning-center-models/types";

interface BlockoutMonth {
  readonly year: number;
  readonly monthIndex: number;
  readonly daysInMonth: number;
}

const validZones = new Map<string, boolean>();

const isValidTimeZone = (zone: string): boolean => {
  const known = validZones.get(zone);
  if (known !== undefined) {
    return known;
  }
  let valid = true;
  try {
    formatCalendarDayInTimeZone(new Date(0), zone);
  } catch {
    valid = false;
  }
  validZones.set(zone, valid);
  return valid;
};

/**
 * The calendar a blockout is read on: its Planning Center zone when valid, else the
 * congregation's (the same calendar-day rule the server compares blockouts with plans by).
 */
export const blockoutZone = (
  blockout: Pick<Blockout, "timeZone">,
  orgZone: string
): string => {
  const zone = blockout.timeZone?.trim() ?? "";
  return zone !== "" && isValidTimeZone(zone) ? zone : orgZone;
};

/** `YYYY-MM-DD` of a blockout's first and last blocked days, on its own calendar. */
export const blockoutDayRange = (blockout: Blockout, orgZone: string) => {
  const zone = blockoutZone(blockout, orgZone);
  return {
    start: formatCalendarDayInTimeZone(blockout.startsAt, zone),
    end: formatCalendarDayInTimeZone(blockout.endsAt, zone),
  };
};

/** Starts at midnight and ends at the last minute of a day, as Planning Center writes all-day blockouts. */
export const isAllDay = (
  blockout: Pick<Blockout, "startsAt" | "endsAt">,
  zone: string
): boolean =>
  formatWallTimeInTimeZone(blockout.startsAt, zone).timeValue === "00:00" &&
  ["23:59", "00:00"].includes(
    formatWallTimeInTimeZone(blockout.endsAt, zone).timeValue
  );

/**
 * "Fri, Oct 30 to Mon, Nov 2", "Sat, Oct 3", or "Sat, Oct 3, 9:00 AM to 5:00 PM". Years show for
 * dates outside the current year.
 */
export const describeBlockoutDates = (
  blockout: Blockout,
  orgZone: string,
  todayKey: string
): string => {
  const zone = blockoutZone(blockout, orgZone);
  const range = blockoutDayRange(blockout, orgZone);
  const year = todayKey.slice(0, 4);
  const day = (instant: Date, key: string) =>
    formatCalendarDateLabel(
      instant,
      zone,
      key.startsWith(year) ? "weekdayMonthDay" : "weekdayMonthDayYear"
    );
  const start = day(blockout.startsAt, range.start);
  const end = day(blockout.endsAt, range.end);
  if (isAllDay(blockout, zone)) {
    return range.start === range.end ? start : `${start} to ${end}`;
  }
  const startTime = formatTimeOfDay(blockout.startsAt, zone);
  const endTime = formatTimeOfDay(blockout.endsAt, zone);
  return range.start === range.end
    ? `${start}, ${startTime} to ${endTime}`
    : `${start}, ${startTime} to ${end}, ${endTime}`;
};

/** "5 days" for a multi-day blockout; null for a single day. */
export const describeBlockoutLength = (
  blockout: Blockout,
  orgZone: string
): string | null => {
  const range = blockoutDayRange(blockout, orgZone);
  const days = orgCalendarDaysRefMinusItem(range.start, range.end) + 1;
  return days > 1 ? `${days} days` : null;
};

/** The blockout covers this instant. */
export const isAwayNow = (blockout: Blockout, now: Date): boolean =>
  blockout.startsAt.getTime() <= now.getTime() &&
  now.getTime() <= blockout.endsAt.getTime();

/** A row in a blockout list: one blockout, or the next date of a repeating one. */
export interface UpcomingBlockout {
  readonly blockout: Blockout;
  /** Further dates of the same repeating blockout. */
  readonly laterDates: number;
}

/** Soonest first, with a repeating blockout's dates folded into its next one. */
export const upcomingBlockouts = (
  blockouts: readonly Blockout[]
): readonly UpcomingBlockout[] => {
  const rows = new Map<string, UpcomingBlockout>();
  for (const blockout of blockouts.toSorted(
    (a, b) => a.startsAt.getTime() - b.startsAt.getTime()
  )) {
    const key = blockout.repeatingBlockoutId ?? blockout.id;
    const row = rows.get(key);
    rows.set(
      key,
      row === undefined
        ? { blockout, laterDates: 0 }
        : { ...row, laterDates: row.laterDates + 1 }
    );
  }
  return [...rows.values()];
};

/** The blockouts covering each day of `month`, each read on its own calendar. */
export const blockoutsByDay = (
  month: BlockoutMonth,
  blockouts: readonly Blockout[],
  orgZone: string
): ReadonlyMap<number, readonly Blockout[]> => {
  const byDay = new Map<number, Blockout[]>();
  const key = `${month.year}-${String(month.monthIndex + 1).padStart(2, "0")}`;
  const count = Math.min(Math.max(Math.trunc(month.daysInMonth), 0), 31);
  for (const blockout of blockouts) {
    const range = blockoutDayRange(blockout, orgZone);
    for (let day = 1; day <= count; day += 1) {
      const dayKey = `${key}-${String(day).padStart(2, "0")}`;
      if (dayKey >= range.start && dayKey <= range.end) {
        byDay.set(day, [...(byDay.get(day) ?? []), blockout]);
      }
    }
  }
  return byDay;
};
