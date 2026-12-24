/** Rules for a person's own schedule, shared by the web page and the native screen. */
import {
  addCalendarDaysToDayKey,
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
  orgCalendarDaysRefMinusItem,
} from "@pcobooster/planning-center-models/calendar";

/** Calendar days (YYYY-MM-DD), both included. */
export interface DaySpan {
  readonly startDay: string;
  readonly endDay: string;
}

export type MyScheduleStatus = "confirmed" | "pending";

export interface MyScheduleItem {
  readonly id: string;
  readonly status: MyScheduleStatus;
  readonly sortDate: Date;
}

/** A span between two days picked in either order. */
export const spanBetween = (first: string, second: string): DaySpan =>
  first <= second
    ? { startDay: first, endDay: second }
    : { startDay: second, endDay: first };

export const spanCoversDay = (
  { startDay, endDay }: DaySpan,
  dayKey: string
): boolean => dayKey >= startDay && dayKey <= endDay;

export const spanDayCount = ({ startDay, endDay }: DaySpan): number =>
  orgCalendarDaysRefMinusItem(startDay, endDay) + 1;

/** UTC noon on a civil day: a carrier for formatting, always read in UTC. */
const dayCarrier = (dayKey: string): Date => new Date(`${dayKey}T12:00:00Z`);

/** "Sun, Oct 5" */
export const formatDayKey = (dayKey: string): string =>
  formatCalendarDateLabel(dayCarrier(dayKey), "UTC", "weekdayMonthDay");

/** "Sun, Oct 5", or "Sun, Oct 5 to Tue, Oct 7" */
export const formatDaySpan = ({ startDay, endDay }: DaySpan): string =>
  startDay === endDay
    ? formatDayKey(startDay)
    : `${formatDayKey(startDay)} to ${formatDayKey(endDay)}`;

export const monthKeyOf = (dayKey: string): string => dayKey.slice(0, 7);

export const shiftMonth = (monthKey: string, months: number): string => {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1))
    .toISOString()
    .slice(0, 7);
};

/** "October 2026" */
export const formatMonthKey = (monthKey: string): string =>
  formatCalendarDateLabel(dayCarrier(`${monthKey}-01`), "UTC", "monthYear");

/** The month's days in Sunday-first weeks; `null` pads the first week. */
export const monthDays = (monthKey: string): (string | null)[] => {
  const first = `${monthKey}-01`;
  const count = orgCalendarDaysRefMinusItem(
    first,
    `${shiftMonth(monthKey, 1)}-01`
  );
  return [
    ...Array.from({ length: dayCarrier(first).getUTCDay() }, () => null),
    ...Array.from({ length: count }, (_, index) =>
      addCalendarDaysToDayKey(first, index)
    ),
  ];
};

interface BlockoutEffects<Item> {
  readonly declined: Item[];
  readonly kept: Item[];
}

/** What blocking a span does: unanswered requests in it are declined, accepted ones stay. */
export const blockoutEffects = <Item extends MyScheduleItem>(
  span: DaySpan,
  items: readonly Item[],
  orgTimeZone: string
): BlockoutEffects<Item> => {
  const inSpan = items.filter((item) =>
    spanCoversDay(span, formatCalendarDayInTimeZone(item.sortDate, orgTimeZone))
  );
  return {
    declined: inSpan.filter((item) => item.status === "pending"),
    kept: inSpan.filter((item) => item.status === "confirmed"),
  };
};
