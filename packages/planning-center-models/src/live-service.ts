/**
 * Following a service while someone runs it in Planning Center's Services LIVE: what is on, what
 * comes next, and how far off the plan it runs.
 */
import { spareIdsOf } from "@pcobooster/planning-center-models/spare-items";
import type {
  PlanItem,
  PlanTime,
} from "@pcobooster/planning-center-models/types";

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
      readonly endsAt: Date | null;
    }
  | { readonly phase: "finished" };

/** An operator often leaves the last item open, so one this far over is taken as ended. */
const ABANDONED_AFTER_MS = 60 * MS_PER_MINUTE;

const lengthMs = (item: PlanItem): number =>
  Math.max(0, item.length ?? 0) * MS_PER_SECOND;

/** What the plan sets aside for an item: nothing for a backup, which runs only if needed. */
const plannedMs = (item: PlanItem, spares: ReadonlySet<string>): number =>
  spares.has(item.id) ? 0 : lengthMs(item);

const isOpen = (record: LiveRecord): boolean =>
  !record.excluded && record.startedAt !== null && record.endedAt === null;

/** What LIVE steps through at one of the plan's times: everything but headers. */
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

/** Milliseconds from the service's start to each item; items before the service are negative. */
const plannedOffsets = (
  order: readonly PlanItem[],
  spares: ReadonlySet<string>
): number[] => {
  const offsets: number[] = [];
  let elapsed = 0;
  let beforeService = 0;
  for (const item of order) {
    offsets.push(elapsed);
    elapsed += plannedMs(item, spares);
    if (item.servicePosition === "pre") {
      beforeService = elapsed;
    }
  }
  return offsets.map((offset) => offset - beforeService);
};

/** When the service itself ends, from its start; items after the service don't count. */
const serviceLengthMs = (
  order: readonly PlanItem[],
  spares: ReadonlySet<string>
): number =>
  order
    .filter((item) => item.servicePosition === "during")
    .reduce((sum, item) => sum + plannedMs(item, spares), 0);

const upcomingFrom = (
  order: readonly PlanItem[],
  spares: ReadonlySet<string>,
  index: number,
  zero: number | null
): UpcomingItem[] => {
  const offsets = plannedOffsets(order, spares);
  return order.slice(index).map((item, position) => ({
    item,
    startsAt:
      zero === null || spares.has(item.id)
        ? null
        : new Date(zero + offsets[index + position]),
  }));
};

const running = (
  order: readonly PlanItem[],
  spares: ReadonlySet<string>,
  index: number,
  startedAt: Date,
  serviceStartsAt: Date | null,
  now: Date
): LiveService => {
  const current = order[index];
  const serviceLength = serviceLengthMs(order, spares);
  const hasSchedule = serviceStartsAt !== null && serviceLength > 0;
  const currentEnds = Math.max(
    startedAt.getTime() + lengthMs(current),
    now.getTime()
  );
  // Where the service would have started for the current item to end when it will.
  const shiftedStart =
    currentEnds -
    plannedOffsets(order, spares)[index] -
    plannedMs(current, spares);
  return {
    phase: "running",
    serviceStartsAt,
    current,
    startedAt,
    upcoming: upcomingFrom(
      order,
      spares,
      index + 1,
      hasSchedule ? shiftedStart : null
    ),
    behind: hasSchedule
      ? Math.round((shiftedStart - serviceStartsAt.getTime()) / MS_PER_SECOND)
      : null,
    endsAt:
      hasSchedule && current.servicePosition !== "post"
        ? new Date(shiftedStart + serviceLength)
        : null,
  };
};

/**
 * Where the service has got to. Null when LIVE is on an item the run sheet in hand doesn't have
 * yet, or the plan has no service times.
 */
export const followLiveService = ({
  items,
  times,
  records,
  now,
}: {
  readonly items: readonly PlanItem[];
  readonly times: readonly PlanTime[];
  readonly records: readonly LiveRecord[];
  readonly now: Date;
}): LiveService | null => {
  const spares = spareIdsOf(items);
  const open = records
    .filter(isOpen)
    .toSorted(
      (a, b) => (b.startedAt?.getTime() ?? 0) - (a.startedAt?.getTime() ?? 0)
    )
    .at(0);
  if (open !== undefined && open.startedAt !== null) {
    const order = orderAt(items, records, open.planTimeId);
    const index = order.findIndex((item) => item.id === open.itemId);
    if (index === -1) {
      return null;
    }
    const abandonedAt =
      open.startedAt.getTime() + lengthMs(order[index]) + ABANDONED_AFTER_MS;
    if (now.getTime() < abandonedAt) {
      const time = times.find(({ id }) => id === open.planTimeId);
      return running(
        order,
        spares,
        index,
        open.startedAt,
        time?.startsAt ?? null,
        now
      );
    }
  }

  const services = times
    .filter((time) => time.timeType === "service")
    .toSorted((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  if (services.length === 0) {
    return null;
  }
  const ran = new Set(
    records.flatMap((record) =>
      record.startedAt === null ? [] : record.planTimeId
    )
  );
  for (const { id, startsAt } of services) {
    const order = orderAt(items, records, id);
    const isOver =
      startsAt.getTime() + serviceLengthMs(order, spares) + ABANDONED_AFTER_MS <
      now.getTime();
    if (!ran.has(id) && !isOver) {
      return {
        phase: "waiting",
        startsAt,
        upcoming: upcomingFrom(order, spares, 0, startsAt.getTime()),
      };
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

/** "On time", "3 min behind", or "2 min ahead". */
export const paceLabel = (behind: number): string => {
  const minutes = Math.trunc(behind / 60);
  if (minutes === 0) {
    return "On time";
  }
  return minutes > 0
    ? `${String(minutes)} min behind`
    : `${String(-minutes)} min ahead`;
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
