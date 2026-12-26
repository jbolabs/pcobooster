/** Rules for a person's own schedule, shared by the web page and the native screen. */
import {
  addCalendarDaysToDayKey,
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
  orgCalendarDaysRefMinusItem,
} from "@pcobooster/planning-center-models/calendar";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import type { PlanTime } from "@pcobooster/planning-center-models/types";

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

interface PositionOnService extends MyScheduleItem {
  readonly planId: string;
  readonly serviceTimes: readonly Date[];
}

/** One service the person is on, with every position they hold there. */
export interface MyScheduleService<Item> {
  /** The first position, which speaks for the service: its plan, day, times, and status. */
  readonly service: Item;
  readonly positions: readonly Item[];
}

/**
 * Joins the positions someone holds at one service, so it is answered once. Positions at
 * different times, or with different answers so far, stay apart, and so do those on a plan in
 * `separate`.
 */
export const joinPositions = <Item extends PositionOnService>(
  entries: readonly Item[],
  separate: ReadonlySet<string> = new Set()
): MyScheduleService<Item>[] => {
  const services = new Map<string, Item[]>();
  for (const entry of entries) {
    const key = separate.has(entry.planId)
      ? entry.id
      : [
          entry.planId,
          entry.status,
          ...entry.serviceTimes.map((time) => time.toISOString()),
        ].join(" ");
    const positions = services.get(key);
    if (positions === undefined) {
      services.set(key, [entry]);
    } else {
      positions.push(entry);
    }
  }
  return [...services.values()].flatMap((positions) => {
    const [service] = positions;
    return service === undefined ? [] : [{ service, positions }];
  });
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

/** The day someone declining a service could block too; null once it already is. */
export const dayToBlock = (
  { sortDate }: Pick<MyScheduleItem, "sortDate">,
  blocked: readonly DaySpan[],
  orgTimeZone: string
): string | null => {
  const day = formatCalendarDayInTimeZone(sortDate, orgTimeZone);
  return blocked.some((span) => spanCoversDay(span, day)) ? null : day;
};

/** What else is on the day of a request or an open spot, when it matters to the answer. */
export const requestNote = (
  request: Pick<MyScheduleRequest, "planId" | "sortDate">,
  schedule: readonly MyScheduleRequest[],
  blocked: readonly DaySpan[],
  orgTimeZone: string
): string | null => {
  const dayOf = ({ sortDate }: Pick<MyScheduleRequest, "sortDate">) =>
    formatCalendarDayInTimeZone(sortDate, orgTimeZone);
  const day = dayOf(request);
  if (blocked.some((span) => spanCoversDay(span, day))) {
    return "You blocked this day";
  }
  const others = schedule.filter(
    (candidate) =>
      candidate.planId !== request.planId && dayOf(candidate) === day
  );
  const serving = others.find(({ status }) => status === "confirmed");
  if (serving !== undefined) {
    return `Also serving at ${serving.serviceTypeName} that day`;
  }
  const asked = others.find(({ status }) => status === "pending");
  return asked === undefined
    ? null
    : `Also asked for ${asked.serviceTypeName} that day`;
};

/** The requests with nothing else on their day, which can be accepted without a closer look. */
export const requestsWithoutNote = <Item extends MyScheduleRequest>(
  requests: readonly MyScheduleService<Item>[],
  schedule: readonly MyScheduleRequest[],
  blocked: readonly DaySpan[],
  orgTimeZone: string
): MyScheduleService<Item>[] =>
  requests.filter(
    ({ service }) =>
      requestNote(service, schedule, blocked, orgTimeZone) === null
  );

/** The times besides services that someone is on, each once however many positions list it. */
export const otherTimeIdsOf = (
  positions: readonly { readonly otherTimeIds: readonly string[] }[]
): string[] => [
  ...new Set(positions.flatMap(({ otherTimeIds }) => otherTimeIds)),
];

/**
 * The rehearsals and other times someone is on, earliest first: "Band rehearsal, Thu, Dec 24,
 * 7:00 PM". One on the service's own day leaves the day out.
 */
export const rehearsalLines = (
  service: Pick<MyScheduleItem, "sortDate">,
  timeIds: readonly string[],
  times: readonly PlanTime[],
  orgTimeZone: string
): { readonly id: string; readonly text: string }[] => {
  const serviceDay = formatCalendarDayInTimeZone(service.sortDate, orgTimeZone);
  const own = new Set(timeIds);
  return times
    .filter(({ id, timeType }) => timeType !== "service" && own.has(id))
    .toSorted((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .map(({ id, name, timeType, startsAt }) => {
      const fallback = timeType === "rehearsal" ? "Rehearsal" : "Other time";
      const day =
        formatCalendarDayInTimeZone(startsAt, orgTimeZone) === serviceDay
          ? []
          : [formatCalendarDateLabel(startsAt, orgTimeZone, "weekdayMonthDay")];
      return {
        id,
        text: [
          name.trim() === "" ? fallback : name,
          ...day,
          formatTimeOfDay(startsAt, orgTimeZone),
        ].join(", "),
      };
    });
};

/** What each plan says about the person: one unanswered position there leaves it to answer. */
export const statusByPlan = (
  schedule: readonly Pick<MyScheduleRequest, "planId" | "status">[]
): Map<string, MyScheduleStatus> => {
  const plans = new Map<string, MyScheduleStatus>();
  for (const { planId, status } of schedule) {
    if (plans.get(planId) !== "pending") {
      plans.set(planId, status);
    }
  }
  return plans;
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
