/**
 * Reads the days a calendar file says someone is away. It runs in the browser, so the calendar
 * itself is never uploaded.
 */
import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type {
  AwayEvent,
  DaySpan,
} from "@pcobooster/planning-center-models/my-schedule";
import { strFromU8, unzipSync } from "fflate";
import ICAL from "ical.js";

/** Someone plans about this far ahead; a yearly event shows up once. */
const DAYS_AHEAD = 365;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
/** Enough for a daily event that began decades ago. */
const MAX_OCCURRENCES = 20_000;
const SECONDS_PER_DAY = 86_400;
const ZIP_SIGNATURE = "PK\u0003\u0004";

const isZip = (bytes: Uint8Array): boolean =>
  strFromU8(bytes.subarray(0, ZIP_SIGNATURE.length), true) === ZIP_SIGNATURE;

/** The calendars in a file: itself, or each one inside the ZIP that Google Calendar exports. */
const calendarTexts = (bytes: Uint8Array): string[] => {
  if (!isZip(bytes)) {
    return [strFromU8(bytes)];
  }
  let unpackedBytes = 0;
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (!name.toLowerCase().endsWith(".ics")) {
        return false;
      }
      unpackedBytes += originalSize;
      if (unpackedBytes > MAX_FILE_BYTES) {
        throw new Error("The calendars in this file are too large.");
      }
      return true;
    },
  });
  return Object.values(files).map((file) => strFromU8(file));
};

/**
 * The day an event's time falls on where the event is, which is how the person's own calendar
 * shows it. Only a UTC time names no place, so it is read in the organization's zone.
 */
const dayOf = (time: ICAL.Time, orgTimeZone: string): string =>
  time.zone === ICAL.Timezone.utcTimezone
    ? formatCalendarDayInTimeZone(time.toJSDate(), orgTimeZone)
    : [
        String(time.year).padStart(4, "0"),
        String(time.month).padStart(2, "0"),
        String(time.day).padStart(2, "0"),
      ].join("-");

/** The days an event takes up, or null when it lasts less than a day. */
const daysAway = (
  start: ICAL.Time,
  end: ICAL.Time,
  orgTimeZone: string
): DaySpan | null => {
  if (
    !start.isDate &&
    end.subtractDateTz(start).toSeconds() < SECONDS_PER_DAY
  ) {
    return null;
  }
  const startDay = dayOf(start, orgTimeZone);
  // An end is the moment after the event, so one at midnight belongs to the day before.
  const last = end.clone();
  if (last.isDate) {
    last.adjust(-1, 0, 0, 0);
  } else {
    last.adjust(0, 0, 0, -1);
  }
  const endDay = dayOf(last, orgTimeZone);
  return { startDay, endDay: endDay < startDay ? startDay : endDay };
};

const occurrences = function* occurrences(
  event: ICAL.Event
): Generator<{ item: ICAL.Event; start: ICAL.Time; end: ICAL.Time }> {
  if (!event.isRecurring()) {
    yield { item: event, start: event.startDate, end: event.endDate };
    return;
  }
  const dates = event.iterator();
  for (let count = 0; count < MAX_OCCURRENCES; count += 1) {
    // The iterator answers undefined once a repeating event has ended.
    const next: ICAL.Time | undefined = dates.next();
    if (next === undefined) {
      return;
    }
    const { item, startDate, endDate } = event.getOccurrenceDetails(next);
    yield { item, start: startDate, end: endDate };
  }
};

const isException = (component: ICAL.Component): boolean =>
  component.hasProperty("recurrence-id");

const awayEventsIn = (
  text: string,
  todayKey: string,
  orgTimeZone: string
): Omit<AwayEvent, "id">[] => {
  const lastDay = addCalendarDaysToDayKey(todayKey, DAYS_AHEAD);
  const calendar = ICAL.Component.fromString(text);
  const components = calendar.getAllSubcomponents("vevent");
  const masters = new Set(
    components.flatMap((component) =>
      isException(component) ? [] : [component.getFirstPropertyValue("uid")]
    )
  );
  const away: Omit<AwayEvent, "id">[] = [];
  for (const component of components) {
    // A changed repeat is read with the event it belongs to, unless only the repeat was exported.
    if (
      isException(component) &&
      masters.has(component.getFirstPropertyValue("uid"))
    ) {
      continue;
    }
    if (!component.hasProperty("dtstart")) {
      continue;
    }
    for (const { item, start, end } of occurrences(new ICAL.Event(component))) {
      if (dayOf(start, orgTimeZone) > lastDay) {
        break;
      }
      const days = daysAway(start, end, orgTimeZone);
      const isCancelled =
        item.component.getFirstPropertyValue("status") === "CANCELLED";
      if (days !== null && days.endDay >= todayKey && !isCancelled) {
        away.push({
          title: (item.summary ?? "").trim() || "Untitled event",
          startDay: days.startDay < todayKey ? todayKey : days.startDay,
          endDay: days.endDay,
        });
      }
    }
  }
  return away;
};

/** Events of a day or longer from today through the next year, in order, each listed once. */
export const readAwayEvents = (
  bytes: Uint8Array,
  { todayKey, orgTimeZone }: { todayKey: string; orgTimeZone: string }
): AwayEvent[] => {
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new Error("This file is too large.");
  }
  const texts = calendarTexts(bytes);
  if (texts.length === 0) {
    throw new Error("This file has no calendar in it.");
  }
  const events = new Map<string, AwayEvent>();
  for (const text of texts) {
    for (const event of awayEventsIn(text, todayKey, orgTimeZone)) {
      const id = `${event.startDay}:${event.endDay}:${event.title}`;
      events.set(id, { ...event, id });
    }
  }
  return [...events.values()].toSorted((left, right) =>
    left.id.localeCompare(right.id)
  );
};
