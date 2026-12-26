/** The same days away again and again, such as every other Sunday. */
import {
  addCalendarDaysToDayKey,
  formatCalendarDateLabel,
} from "@pcobooster/planning-center-models/calendar";
import {
  monthKeyOf,
  shiftMonth,
  spanDayCount,
} from "@pcobooster/planning-center-models/my-schedule";
import type { DaySpan } from "@pcobooster/planning-center-models/my-schedule";

export type RepeatEvery = "week" | "twoWeeks" | "month";

/** Each date is saved on its own, so a repeat stops after half a year. */
export const MAX_REPEAT_DAYS = 26 * 7;

/** More days than this would run into their own next repeat. */
export const MAX_REPEATED_SPAN = 7;

const ORDINALS = ["first", "second", "third", "fourth"];

const dayOfMonth = (dayKey: string): number => Number(dayKey.slice(8));

/** 0 for the month's first Sunday, when the day is a Sunday; 4 for a fifth. */
const weekOfMonth = (dayKey: string): number =>
  Math.floor((dayOfMonth(dayKey) - 1) / 7);

/** "second Sunday", or "last Sunday" for a fifth, which most months lack. */
export const weekdayOfMonthLabel = (dayKey: string): string => {
  const weekday = formatCalendarDateLabel(
    new Date(`${dayKey}T12:00:00Z`),
    "UTC",
    "weekdayLong"
  );
  return `${ORDINALS[weekOfMonth(dayKey)] ?? "last"} ${weekday}`;
};

const inMonth = (dayKey: string, months: number): string => {
  const monthKey = shiftMonth(monthKeyOf(dayKey), months);
  const weekday = new Date(`${dayKey}T12:00:00Z`).getUTCDay();
  const first = `${monthKey}-01`;
  const lead = (weekday - new Date(`${first}T12:00:00Z`).getUTCDay() + 7) % 7;
  const week = weekOfMonth(dayKey);
  const day = addCalendarDaysToDayKey(first, lead + week * 7);
  // A fifth stands for the last.
  return monthKeyOf(day) === monthKey ? day : addCalendarDaysToDayKey(day, -7);
};

const nthStart = (startDay: string, every: RepeatEvery, nth: number) =>
  every === "month"
    ? inMonth(startDay, nth)
    : addCalendarDaysToDayKey(startDay, nth * (every === "week" ? 7 : 14));

/** The days, and each repeat of them that starts by `untilDay`. */
export const repeatDays = (
  span: DaySpan,
  every: RepeatEvery,
  untilDay: string
): DaySpan[] => {
  const latest = addCalendarDaysToDayKey(span.startDay, MAX_REPEAT_DAYS);
  const last = untilDay < latest ? untilDay : latest;
  const length = spanDayCount(span);
  const repeats = [span];
  for (let nth = 1; ; nth += 1) {
    const startDay = nthStart(span.startDay, every, nth);
    if (startDay > last) {
      return repeats;
    }
    repeats.push({
      startDay,
      endDay: addCalendarDaysToDayKey(startDay, length - 1),
    });
  }
};
