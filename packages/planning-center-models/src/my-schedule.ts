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

export interface MyScheduleRequest extends MyScheduleItem {
  readonly planId: string;
  readonly serviceTypeName: string;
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

/** What else is on a request's day, when it matters to the answer. */
export const requestNote = (
  request: MyScheduleRequest,
  schedule: readonly MyScheduleRequest[],
  blocked: readonly DaySpan[],
  orgTimeZone: string
): string | null => {
  const dayOf = ({ sortDate }: MyScheduleRequest) =>
    formatCalendarDayInTimeZone(sortDate, orgTimeZone);
  const day = dayOf(request);
  if (blocked.some((span) => spanCoversDay(span, day))) {
    return "You blocked this day";
  }
  const other = schedule.find(
    (candidate) =>
      candidate.status === "confirmed" &&
      candidate.planId !== request.planId &&
      dayOf(candidate) === day
  );
  return other === undefined
    ? null
    : `Also serving at ${other.serviceTypeName} that day`;
};

/** What a calendar day says about the person: an unanswered request wins a shared day. */
export const statusByDay = (
  schedule: readonly MyScheduleItem[],
  orgTimeZone: string
): Map<string, MyScheduleStatus> => {
  const days = new Map<string, MyScheduleStatus>();
  for (const { sortDate, status } of schedule) {
    const day = formatCalendarDayInTimeZone(sortDate, orgTimeZone);
    if (days.get(day) !== "pending") {
      days.set(day, status);
    }
  }
  return days;
};

/**
 * Blockouts in order, each repeating one under its next dates. One whose dates aren't read yet
 * is left out: its own days are its first ones, often long past.
 */
export const listBlockouts = <
  Blockout extends DaySpan & { readonly id: string; readonly repeats: boolean },
  Dates extends DaySpan,
>(
  blockouts: readonly Blockout[],
  datesById: ReadonlyMap<string, readonly Dates[]>
): (Blockout & DaySpan)[] =>
  blockouts
    .flatMap((blockout) => {
      if (!blockout.repeats) {
        return [blockout];
      }
      const [next] = (datesById.get(blockout.id) ?? []).toSorted(
        (left, right) => left.startDay.localeCompare(right.startDay)
      );
      return next === undefined
        ? []
        : [{ ...blockout, ...next, id: blockout.id }];
    })
    .toSorted((left, right) => left.startDay.localeCompare(right.startDay));

/**
 * Days picked by tapping: the first tap starts a stretch, a second ends it, and a tap on the
 * only picked day clears it. A tap after a finished stretch starts over.
 */
export const pickDay = (
  picked: DaySpan | null,
  dayKey: string
): DaySpan | null => {
  if (picked === null || picked.startDay !== picked.endDay) {
    return { startDay: dayKey, endDay: dayKey };
  }
  return picked.startDay === dayKey
    ? null
    : spanBetween(picked.startDay, dayKey);
};

/** An event from the person's own calendar that lasts a day or longer. */
export interface AwayEvent extends DaySpan {
  readonly id: string;
  readonly title: string;
}

/** Whether every day of a span is blocked, by one stretch or several. */
export const isFullyBlocked = (
  { startDay, endDay }: DaySpan,
  blocked: readonly DaySpan[]
): boolean => {
  for (
    let day = startDay;
    day <= endDay;
    day = addCalendarDaysToDayKey(day, 1)
  ) {
    if (!blocked.some((span) => spanCoversDay(span, day))) {
      return false;
    }
  }
  return true;
};

/** Joins spans that share days, so no day is blocked twice. */
export const mergeAwayEvents = (
  events: readonly AwayEvent[]
): (DaySpan & { titles: string[] })[] => {
  const merged: (DaySpan & { titles: string[] })[] = [];
  for (const { startDay, endDay, title } of events.toSorted((left, right) =>
    left.startDay.localeCompare(right.startDay)
  )) {
    const last = merged.at(-1);
    if (last === undefined || startDay > last.endDay) {
      merged.push({ startDay, endDay, titles: [title] });
    } else {
      merged[merged.length - 1] = {
        startDay: last.startDay,
        endDay: endDay > last.endDay ? endDay : last.endDay,
        titles: last.titles.includes(title)
          ? last.titles
          : [...last.titles, title],
      };
    }
  }
  return merged;
};
