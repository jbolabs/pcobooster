/** How long each item of an order is taken to run, and so when each one starts. */
import { spareIdsOf } from "@pcobooster/planning-center-models/spare-items";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

export interface PlannedLength {
  /** Null when nobody can say, so the clock stops there. */
  readonly seconds: number | null;
  /** A song without a length takes a guessed one. */
  readonly isGuess: boolean;
}

export interface PlanClock {
  /** False for what no time is planned for: headers, a warm-up, and songs kept aside. */
  readonly hasTime: (item: PlanItem) => boolean;
  readonly lengthOf: (item: PlanItem) => PlannedLength;
}

export interface Start {
  /** Seconds from the start of the service; negative before it. */
  readonly offset: number;
  /** A length before it had to be guessed. */
  readonly isAbout: boolean;
}

export const secondsOf = (item: PlanItem): number =>
  item.itemType === "header" ? 0 : Math.max(0, item.length ?? 0);

/** What a song without a length takes on average; null when too few songs have one to go by. */
const averageSongLength = (songs: readonly PlanItem[]): number | null => {
  const known = songs.flatMap((song) => secondsOf(song) || []);
  return known.length === 0 || known.length * 2 < songs.length
    ? null
    : known.reduce((sum, seconds) => sum + seconds, 0) / known.length;
};

/** Whether so few of the items between the songs have a length that a missing one means unplanned. */
const areItemsUnplanned = (timed: readonly PlanItem[]): boolean => {
  const between = timed.filter(({ itemType }) => itemType !== "song");
  return (
    between.filter((item) => secondsOf(item) > 0).length * 2 < between.length
  );
};

/**
 * The rules for one plan's order. A song always takes time, so one without a length takes the
 * arrangement's, or the average of the others; when too few have one, nobody can say. Another
 * item without a length takes none, unless most of them have none.
 */
export const planClockOf = (items: readonly PlanItem[]): PlanClock => {
  const warmUpId = warmUpIdOf(items);
  const spareIds = spareIdsOf(items);
  const hasTime = (item: PlanItem): boolean =>
    item.itemType !== "header" &&
    item.id !== warmUpId &&
    !spareIds.has(item.id);
  const timed = items.filter(hasTime);
  const average = averageSongLength(
    timed.filter(({ itemType }) => itemType === "song")
  );
  const itemsUnplanned = areItemsUnplanned(timed);
  const lengthOf = (item: PlanItem): PlannedLength => {
    if (!hasTime(item)) {
      return { seconds: 0, isGuess: false };
    }
    const seconds = secondsOf(item);
    if (seconds > 0) {
      return { seconds, isGuess: false };
    }
    if (item.itemType !== "song") {
      return { seconds: itemsUnplanned ? null : 0, isGuess: false };
    }
    const usual = item.arrangement?.length ?? 0;
    return average === null
      ? { seconds: null, isGuess: false }
      : { seconds: usual > 0 ? usual : average, isGuess: true };
  };
  return { hasTime, lengthOf };
};

/**
 * Where the clock stands at each item, counting on from the service's start and, for items before
 * the service, back from it. It stops at an item whose length nobody can say. Items that no time
 * is planned for are in it too, taking none.
 */
export const startsOf = (
  ordered: readonly PlanItem[],
  clock: PlanClock
): ReadonlyMap<string, Start> => {
  const starts = new Map<string, Start>();
  const before = ordered.filter((item) => item.servicePosition === "pre");
  let offset = 0;
  let isAbout = false;
  for (const item of before.toReversed()) {
    const { seconds, isGuess } = clock.lengthOf(item);
    if (seconds === null) {
      break;
    }
    isAbout ||= isGuess;
    offset -= seconds;
    starts.set(item.id, { offset, isAbout });
  }
  offset = 0;
  isAbout = false;
  const during = ordered.filter((item) => item.servicePosition === "during");
  const after = ordered.filter((item) => item.servicePosition === "post");
  for (const item of [...during, ...after]) {
    starts.set(item.id, { offset, isAbout });
    const { seconds, isGuess } = clock.lengthOf(item);
    if (seconds === null) {
      break;
    }
    isAbout ||= isGuess;
    offset += seconds;
  }
  return starts;
};
