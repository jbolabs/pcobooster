/** Which of a plan's times moved, were added or removed since the person last looked at them. */
import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import { planTimeName } from "@pcobooster/planning-center-models/plan-brief";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { Equal, Schema } from "effect";

const seenTimeSchema = Schema.Struct({
  startsAt: Schema.Date,
  name: Schema.String,
  timeType: Schema.Literals(["service", "rehearsal", "other"]),
  /** Whether the person was on it when their own schedule last showed it. */
  isTheirs: Schema.Boolean,
  /** When their schedule last said this service starts; it can lag behind the plan. */
  listedAt: Schema.NullOr(Schema.Date),
  /** The day the person first saw that it was gone; null while it is on the plan. */
  removedOn: Schema.NullOr(Schema.String),
  change: Schema.NullOr(
    Schema.Struct({
      /** The day the person first saw it. */
      seenOn: Schema.String,
      /** When it started before that; null when it wasn't on the plan. */
      before: Schema.NullOr(Schema.Date),
    })
  ),
});
export type SeenTime = typeof seenTimeSchema.Type;

/** One plan's times as the person last saw them, by id. */
const seenTimesSchema = Schema.Record(Schema.String, seenTimeSchema);
export type SeenTimes = typeof seenTimesSchema.Type;

/** Plans as this device last showed their times, the one that changed most recently first. */
export const seenTimePlansSchema = Schema.Array(
  Schema.Struct({ planId: Schema.String, times: seenTimesSchema })
);
export type SeenTimePlans = typeof seenTimePlansSchema.Type;

/** Past plans are never looked at again, so the ones changed longest ago make room. */
const MAX_PLANS = 60;

const seenNow = (
  time: PlanTime,
  known: SeenTime | undefined,
  change: SeenTime["change"]
): SeenTime => ({
  startsAt: time.startsAt,
  name: planTimeName(time),
  timeType: time.timeType,
  isTheirs: known?.isTheirs ?? false,
  listedAt: known?.listedAt ?? null,
  removedOn: null,
  change,
});

const seeAgain = (
  known: SeenTime | undefined,
  time: PlanTime,
  today: string
): SeenTime => {
  if (known === undefined) {
    return seenNow(time, undefined, { seenOn: today, before: null });
  }
  // A change stays marked for the rest of the day it was seen, so one glance doesn't lose it.
  const change = known.change?.seenOn === today ? known.change : null;
  const isSame = time.startsAt.getTime() === known.startsAt.getTime();
  if (isSame || (change !== null && change.before === null)) {
    return seenNow(time, known, change);
  }
  const before = change?.before ?? known.startsAt;
  const isBack = before.getTime() === time.startsAt.getTime();
  return seenNow(time, known, isBack ? null : { seenOn: today, before });
};

/**
 * The plan's times as seen today, each with what changed since the last look, then the ones taken
 * off since. The first look at a plan has nothing to compare with, so nothing is marked.
 */
export const seeTimes = (
  known: SeenTimes | undefined,
  times: readonly PlanTime[],
  today: string
): SeenTimes => {
  if (known === undefined || Object.keys(known).length === 0) {
    return Object.fromEntries(
      times.map((time) => [time.id, seenNow(time, undefined, null)])
    );
  }
  const seen = new Map(
    times.map((time) => [time.id, seeAgain(known[time.id], time, today)])
  );
  for (const [id, time] of Object.entries(known)) {
    // A removed one is named for the day the person first sees that it is gone.
    if (!seen.has(id) && (time.removedOn ?? today) === today) {
      seen.set(id, { ...time, removedOn: today, change: null });
    }
  }
  return Object.fromEntries(seen);
};

/** What a schedule says about the times someone is on. */
export interface OwnTimes {
  /** When their services start; empty when Planning Center doesn't say. */
  readonly serviceTimes: readonly Date[];
  /** Their rehearsals and other times. */
  readonly otherTimeIds: readonly string[];
}

/** The times with the ones someone is on now marked as theirs; a removed one stays as it was. */
export const withOwnTimes = (
  seen: SeenTimes,
  { serviceTimes, otherTimeIds }: OwnTimes
): SeenTimes => {
  const starts = new Set(serviceTimes.map((time) => time.getTime()));
  const otherIds = new Set(otherTimeIds);
  const own = (id: string, time: SeenTime): SeenTime => {
    if (time.timeType !== "service") {
      return { ...time, isTheirs: otherIds.has(id) };
    }
    // A schedule read before the plan's times still has a moved service where it was.
    const listedAt =
      [time.startsAt, time.change?.before, time.listedAt].find((start) =>
        starts.has(start?.getTime() ?? Number.NaN)
      ) ?? null;
    return {
      ...time,
      isTheirs: starts.size === 0 || listedAt !== null,
      listedAt,
    };
  };
  return Object.fromEntries(
    Object.entries(seen).map(([id, time]) => [
      id,
      time.removedOn === null ? own(id, time) : time,
    ])
  );
};

/** The plan's times as someone sees them today, theirs marked where the screen knows them. */
export const lookAtTimes = (
  known: SeenTimes | undefined,
  times: readonly PlanTime[],
  today: string,
  own?: OwnTimes
): SeenTimes => {
  const seen = seeTimes(known, times, today);
  return own === undefined ? seen : withOwnTimes(seen, own);
};

/** When someone's services start now, also where their schedule was read before one moved. */
export const currentServiceTimes = (
  serviceTimes: readonly Date[],
  seen: SeenTimes
): Date[] => {
  const listed = new Set(serviceTimes.map((time) => time.getTime()));
  const movedTo = new Map(
    Object.values(seen).flatMap(({ listedAt, removedOn, startsAt }) =>
      listedAt === null || removedOn !== null || listed.has(startsAt.getTime())
        ? []
        : [[listedAt.getTime(), startsAt] as const]
    )
  );
  return serviceTimes
    .map((time) => movedTo.get(time.getTime()) ?? time)
    .toSorted((a, b) => a.getTime() - b.getTime());
};

/** What the person knows once they added or changed a time themselves, which is no news to them. */
export const knowOwnTime = (known: SeenTimes, time: PlanTime): SeenTimes => ({
  ...known,
  [time.id]: seenNow(time, known[time.id], null),
});

/** The same once they removed one. */
export const knowOwnTimeRemoval = (
  known: SeenTimes,
  timeId: string
): SeenTimes =>
  Object.fromEntries(Object.entries(known).filter(([id]) => id !== timeId));

/** The same after an edit to the plan's list of times, which may add, change or remove any. */
export const knowOwnTimeChange = (
  known: SeenTimes,
  before: readonly PlanTime[],
  after: readonly PlanTime[]
): SeenTimes => {
  const kept = new Set(after.map(({ id }) => id));
  const starts = new Map(
    before.map(({ id, startsAt }) => [id, startsAt.getTime()])
  );
  let next = known;
  for (const { id } of before) {
    if (!kept.has(id)) {
      next = knowOwnTimeRemoval(next, id);
    }
  }
  for (const time of after) {
    // A new name or team leaves the mark for where someone else moved it.
    if (starts.get(time.id) !== time.startsAt.getTime()) {
      next = knowOwnTime(next, time);
    }
  }
  return next;
};

/** "Added", "Moved from 7:00 PM" with its day when that changed too, or null when it is as it was. */
export const timeChangeNote = (
  time: SeenTime | undefined,
  timeZone: string
): string | null => {
  if (time === undefined || time.change === null) {
    return null;
  }
  const { before } = time.change;
  if (before === null) {
    return "Added";
  }
  const clock = formatTimeOfDay(before, timeZone);
  return formatCalendarDayInTimeZone(before, timeZone) ===
    formatCalendarDayInTimeZone(time.startsAt, timeZone)
    ? `Moved from ${clock}`
    : `Moved from ${formatCalendarDateLabel(before, timeZone, "weekdayMonthDay")}, ${clock}`;
};

export interface TimeNote {
  readonly id: string;
  readonly text: string;
}

/** "Band rehearsal on Thu, Dec 24 was removed", for each time taken off since the last look. */
export const removedTimeNotes = (
  seen: SeenTimes,
  timeZone: string,
  isShown: (time: SeenTime) => boolean = () => true
): TimeNote[] =>
  Object.entries(seen).flatMap(([id, time]) =>
    time.removedOn === null || !isShown(time)
      ? []
      : [
          {
            id,
            text: `${time.name} on ${formatCalendarDateLabel(time.startsAt, timeZone, "weekdayMonthDay")} was removed`,
          },
        ]
  );

/**
 * What changed about the services someone is at, for a row that lists their times without names:
 * "9:30 AM service moved from 9:00 AM".
 */
export const serviceTimeNotes = (
  seen: SeenTimes,
  timeZone: string
): TimeNote[] =>
  Object.entries(seen).flatMap(([id, time]) => {
    const note = timeChangeNote(time, timeZone);
    return note === null || time.timeType !== "service" || !time.isTheirs
      ? []
      : [
          {
            id,
            text: `${formatTimeOfDay(time.startsAt, timeZone)} service ${note.charAt(0).toLowerCase()}${note.slice(1)}`,
          },
        ];
  });

export const seenTimesOf = (
  plans: SeenTimePlans,
  planId: string
): SeenTimes | undefined => plans.find((plan) => plan.planId === planId)?.times;

/**
 * The plans with one plan's times replaced, or the same list when nothing is new to keep. Their
 * order says nothing, as for songs in `withSeenSongs`.
 */
export const withSeenTimes = (
  plans: SeenTimePlans,
  planId: string,
  times: SeenTimes
): SeenTimePlans =>
  Equal.equals(seenTimesOf(plans, planId), times)
    ? plans
    : [
        { planId, times },
        ...plans.filter((plan) => plan.planId !== planId),
      ].slice(0, MAX_PLANS);
