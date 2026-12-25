/**
 * Following a service while someone runs it in Planning Center's Services LIVE: what is on, what
 * comes next, and how far off the plan it runs.
 */
import {
  planClockOf,
  startsOf,
} from "@pcobooster/planning-center-models/plan-clock";
import type {
  PlanClock,
  Start,
} from "@pcobooster/planning-center-models/plan-clock";
import { servicePartsOf } from "@pcobooster/planning-center-models/service-parts";
import type {
  PlanItem,
  PlanTime,
} from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;

/** One item at one of the plan's times, as LIVE recorded it. */
export interface LiveRecord {
  readonly itemId: string;
  readonly planTimeId: string;
  readonly startedAt: Date | null;
  readonly endedAt: Date | null;
  readonly excluded: boolean;
}

/** An item still to come, and when it should start if everything before it runs to length. */
export interface UpcomingItem {
  readonly item: PlanItem;
  /** Null when the plan can't say, and for a backup, which may never run. */
  readonly startsAt: Date | null;
  /** A length before it had to be guessed. */
  readonly isAbout: boolean;
}

export type LiveService =
  | {
      /** Before a service, including the gap before a second one. */
      readonly phase: "waiting";
      readonly startsAt: Date;
      readonly upcoming: readonly UpcomingItem[];
    }
  | {
      readonly phase: "running";
      readonly serviceStartsAt: Date | null;
      readonly current: PlanItem;
      readonly startedAt: Date;
      readonly upcoming: readonly UpcomingItem[];
      /** Seconds behind the plan, negative when ahead; null when the plan can't say. */
      readonly behind: number | null;
      readonly isBehindAbout: boolean;
      readonly endsAt: Date | null;
      readonly isEndAbout: boolean;
    }
  | { readonly phase: "finished" };

/** An operator often leaves the last item open, so one this far over is taken as ended. */
const ABANDONED_AFTER_MS = 60 * MS_PER_MINUTE;

const lengthMs = (item: PlanItem): number =>
  Math.max(0, item.length ?? 0) * MS_PER_SECOND;

const isOpen = (record: LiveRecord): boolean =>
  !record.excluded && record.startedAt !== null && record.endedAt === null;

/** One of the plan's times, and what LIVE steps through then: everything but headers. */
interface Run {
  readonly startsAt: Date | null;
  readonly order: readonly PlanItem[];
}

interface FollowedPlan {
  readonly items: readonly PlanItem[];
  readonly times: readonly PlanTime[];
  readonly records: readonly LiveRecord[];
}

const orderAt = (
  items: readonly PlanItem[],
  records: readonly LiveRecord[],
  planTimeId: string
): PlanItem[] => {
  const excluded = new Set(
    records.flatMap((record) =>
      record.excluded && record.planTimeId === planTimeId ? record.itemId : []
    )
  );
  return items
    .filter((item) => item.itemType !== "header" && !excluded.has(item.id))
    .toSorted((a, b) => a.sequence - b.sequence);
};

/** The plan time as LIVE runs it: its own service's items, when the order holds several. */
const runAt = (
  { items, times, records }: FollowedPlan,
  planTimeId: string
): Run => {
  const own = servicePartsOf(items, times)?.find(
    ({ time }) => time.id === planTimeId
  );
  return {
    startsAt: times.find(({ id }) => id === planTimeId)?.startsAt ?? null,
    order: orderAt(own?.items ?? items, records, planTimeId),
  };
};

/**
 * Where the open item runs. LIVE can step through another service's items at this time, and then
 * the plan has no time to hold them against.
 */
const runOf = (plan: FollowedPlan, { itemId, planTimeId }: LiveRecord): Run => {
  const own = runAt(plan, planTimeId);
  if (own.order.some(({ id }) => id === itemId)) {
    return own;
  }
  const other = servicePartsOf(plan.items, plan.times)?.find(({ items }) =>
    items.some(({ id }) => id === itemId)
  );
  return {
    startsAt: null,
    order: orderAt(other?.items ?? plan.items, plan.records, planTimeId),
  };
};

/** The services LIVE has run, also when it stepped into one at another service's time. */
const servicesRun = ({
  items,
  times,
  records,
}: FollowedPlan): ReadonlySet<string> => {
  const parts = servicePartsOf(items, times) ?? [];
  return new Set(
    records.flatMap(({ itemId, planTimeId, startedAt }) => {
      if (startedAt === null) {
        return [];
      }
      const part = parts.find((candidate) =>
        candidate.items.some(({ id }) => id === itemId)
      );
      const isAtService = parts.some(({ time }) => time.id === planTimeId);
      return part !== undefined && isAtService
        ? [planTimeId, part.time.id]
        : [planTimeId];
    })
  );
};

/** How long the service itself is planned to take; items after the service don't count. */
const serviceLengthMs = (
  order: readonly PlanItem[],
  clock: PlanClock
): number =>
  order
    .filter((item) => item.servicePosition === "during")
    .reduce(
      (sum, item) => sum + (clock.lengthOf(item).seconds ?? 0) * MS_PER_SECOND,
      0
    );

/** Before the service: its order at the planned times, without a warm-up nobody follows. */
const waiting = (
  startsAt: Date,
  order: readonly PlanItem[],
  clock: PlanClock,
  warmUpId: string | null
): LiveService => {
  const starts = startsOf(order, clock);
  return {
    phase: "waiting",
    startsAt,
    upcoming: order.flatMap((item): UpcomingItem[] => {
      if (item.id === warmUpId) {
        return [];
      }
      const start = starts.get(item.id);
      return [
        {
          item,
          startsAt:
            start === undefined || !clock.hasTime(item)
              ? null
              : new Date(startsAt.getTime() + start.offset * MS_PER_SECOND),
          isAbout: start?.isAbout ?? false,
        },
      ];
    }),
  };
};

/** A moment the order reaches; about, when a length before it had to be guessed. */
interface Moment {
  readonly at: number;
  readonly isAbout: boolean;
}

interface Rest {
  readonly upcoming: readonly UpcomingItem[];
  /** When the service itself ends; null when nobody can say. */
  readonly end: Moment | null;
}

/** How the rest of the order runs on from `from`, until an item whose length nobody can say. */
const runOn = (
  rest: readonly PlanItem[],
  clock: PlanClock,
  from: Moment | null
): Rest => {
  const upcoming: UpcomingItem[] = [];
  let next = from;
  let end = from;
  for (const item of rest) {
    const start = clock.hasTime(item) ? next : null;
    upcoming.push({
      item,
      startsAt: start === null ? null : new Date(start.at),
      isAbout: start?.isAbout ?? false,
    });
    const { seconds, isGuess } = clock.lengthOf(item);
    next =
      next === null || seconds === null
        ? null
        : {
            at: next.at + seconds * MS_PER_SECOND,
            isAbout: next.isAbout || isGuess,
          };
    if (item.servicePosition !== "post") {
      end = next;
    }
  }
  return { upcoming, end };
};

/** Where the plan's clock stands when the current item ends, in seconds from the service's start. */
const plannedEndOf = (
  current: PlanItem,
  rest: readonly PlanItem[],
  starts: ReadonlyMap<string, Start>,
  clock: PlanClock
): Start | null => {
  if (!clock.hasTime(current)) {
    // A warm-up lasts until the first thing with a time of its own.
    const next = rest.find(clock.hasTime);
    return starts.get(next?.id ?? current.id) ?? null;
  }
  const start = starts.get(current.id);
  const { seconds, isGuess } = clock.lengthOf(current);
  return start === undefined || seconds === null
    ? null
    : {
        offset: start.offset + seconds,
        isAbout: start.isAbout || isGuess,
      };
};

/** When the current item should be over: never before now. Null when nobody can say. */
const endOf = (
  current: PlanItem,
  startedAt: Date,
  clock: PlanClock,
  now: Date
): Moment | null => {
  const known = lengthMs(current);
  const { seconds, isGuess } = clock.lengthOf(current);
  if (known === 0 && seconds === null) {
    return null;
  }
  const length = known > 0 ? known : (seconds ?? 0) * MS_PER_SECOND;
  return {
    at: Math.max(startedAt.getTime() + length, now.getTime()),
    isAbout: isGuess,
  };
};

const running = (
  { order, startsAt: serviceStartsAt }: Run,
  current: PlanItem,
  startedAt: Date,
  clock: PlanClock,
  now: Date
): LiveService => {
  const rest = order.slice(order.indexOf(current) + 1);
  const plannedEnd = plannedEndOf(current, rest, startsOf(order, clock), clock);
  const dueAt =
    plannedEnd === null || serviceStartsAt === null
      ? null
      : serviceStartsAt.getTime() + plannedEnd.offset * MS_PER_SECOND;
  const ends = endOf(current, startedAt, clock, now);
  const isWarmUp = !clock.hasTime(current) && lengthMs(current) === 0;
  // The service waits for its time after a warm-up, however early that ends.
  const goesOn =
    isWarmUp && ends !== null
      ? { ...ends, at: Math.max(ends.at, dueAt ?? 0) }
      : ends;
  const { upcoming, end } = runOn(rest, clock, goesOn);
  const isOver = current.servicePosition === "post" || end === null;
  return {
    phase: "running",
    serviceStartsAt,
    current,
    startedAt,
    upcoming,
    behind:
      goesOn === null || dueAt === null
        ? null
        : Math.round((goesOn.at - dueAt) / MS_PER_SECOND),
    isBehindAbout: plannedEnd?.isAbout ?? false,
    endsAt: isOver ? null : new Date(end.at),
    isEndAbout: !isOver && end.isAbout,
  };
};

/**
 * Where the service has got to. Null when LIVE is on an item the run sheet in hand doesn't have
 * yet, or the plan has no service times.
 */
export const followLiveService = ({
  now,
  ...plan
}: FollowedPlan & { readonly now: Date }): LiveService | null => {
  const { items, times, records } = plan;
  const clock = planClockOf(items);
  const open = records
    .filter(isOpen)
    .toSorted(
      (a, b) => (b.startedAt?.getTime() ?? 0) - (a.startedAt?.getTime() ?? 0)
    )
    .at(0);
  if (open !== undefined && open.startedAt !== null) {
    const run = runOf(plan, open);
    const current = run.order.find((item) => item.id === open.itemId);
    if (current === undefined) {
      return null;
    }
    const abandonedAt =
      open.startedAt.getTime() + lengthMs(current) + ABANDONED_AFTER_MS;
    if (now.getTime() < abandonedAt) {
      return running(run, current, open.startedAt, clock, now);
    }
  }

  const services = times
    .filter((time) => time.timeType === "service")
    .toSorted((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  if (services.length === 0) {
    return null;
  }
  const ran = servicesRun(plan);
  for (const { id, startsAt } of services) {
    const { order } = runAt(plan, id);
    const isOver =
      startsAt.getTime() + serviceLengthMs(order, clock) + ABANDONED_AFTER_MS <
      now.getTime();
    if (!ran.has(id) && !isOver) {
      return waiting(startsAt, order, clock, warmUpIdOf(items));
    }
  }
  return { phase: "finished" };
};

/** Seconds left on the running item, negative once it runs over; null when it has no length. */
export const secondsLeft = (
  item: PlanItem,
  startedAt: Date,
  now: Date
): number | null =>
  lengthMs(item) === 0
    ? null
    : Math.ceil(
        (startedAt.getTime() + lengthMs(item) - now.getTime()) / MS_PER_SECOND
      );

/** A stage clock: "4:05", "1:02:09", and "+0:42" once over. */
export const formatCountdown = (seconds: number): string => {
  const total = Math.abs(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  const clock =
    hours > 0
      ? `${String(hours)}:${String(minutes).padStart(2, "0")}:${rest}`
      : `${String(minutes)}:${rest}`;
  return seconds < 0 ? `+${clock}` : clock;
};

/** "On time", "3 min behind", or "2 min ahead"; "~3 min behind" when a length was guessed. */
export const paceLabel = (behind: number, isAbout: boolean): string => {
  const minutes = Math.trunc(behind / 60);
  if (minutes === 0) {
    return "On time";
  }
  const about = isAbout ? "~" : "";
  return minutes > 0
    ? `${about}${String(minutes)} min behind`
    : `${about}${String(-minutes)} min ahead`;
};

const LIVE_POLL_MS = 5000;
const IDLE_POLL_MS = 60 * MS_PER_SECOND;
const NEAR_START_MS = 60 * MS_PER_MINUTE;

/** How often to ask Planning Center: every few seconds only around a service. */
export const livePollInterval = (
  service: LiveService | null,
  now: Date
): number => {
  const isNear =
    service?.phase === "running" ||
    (service?.phase === "waiting" &&
      service.startsAt.getTime() - now.getTime() < NEAR_START_MS);
  return isNear ? LIVE_POLL_MS : IDLE_POLL_MS;
};
