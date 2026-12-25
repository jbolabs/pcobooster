/** The songs on a person's next few services, each once, under the day they first need it. */
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  keyName,
  parseMusicalKey,
} from "@pcobooster/planning-center-models/key-theory";
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import {
  removedSongs,
  seenItemOf,
  songRefOf,
} from "@pcobooster/planning-center-models/seen-songs";
import type {
  RemovedSong,
  SeenSong,
  SeenSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import { servicePartsOf } from "@pcobooster/planning-center-models/service-parts";
import type { ServicePart } from "@pcobooster/planning-center-models/service-parts";
import { sparesOf } from "@pcobooster/planning-center-models/spare-items";
import type {
  PlanItem,
  PlanTime,
} from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

const PLANS_AHEAD = 4;

export interface ScheduledPlan {
  readonly serviceTypeId: string;
  readonly planId: string;
  readonly sortDate: Date;
  /** When the services the person is on start; empty when Planning Center doesn't say. */
  readonly serviceTimes: readonly Date[];
}

/** The person's soonest plans, each once: two positions on a plan are two schedule entries. */
export const nextPlans = (
  entries: readonly ScheduledPlan[]
): ScheduledPlan[] => {
  const byId = new Map<string, ScheduledPlan>();
  for (const entry of entries) {
    const known = byId.get(entry.planId);
    // One position without times may be at any service, so then none can be left out.
    const knowsTimes =
      entry.serviceTimes.length > 0 &&
      (known === undefined || known.serviceTimes.length > 0);
    byId.set(entry.planId, {
      ...entry,
      serviceTimes: knowsTimes
        ? [...(known?.serviceTimes ?? []), ...entry.serviceTimes]
        : [],
    });
  }
  return [...byId.values()]
    .toSorted((a, b) => a.sortDate.getTime() - b.sortDate.getTime())
    .slice(0, PLANS_AHEAD);
};

/** Whether the plan's times could tell which of its songs the person needs. */
export const mayHoldOtherServices = (
  { serviceTimes }: Pick<ScheduledPlan, "serviceTimes">,
  items: readonly PlanItem[]
): boolean =>
  serviceTimes.length > 0 &&
  items.filter(({ itemType }) => itemType === "header").length > 1;

/** The parts of the order the person is there for; null when that is all of it, or isn't known. */
const ownPartsOf = (
  { serviceTimes }: Pick<ScheduledPlan, "serviceTimes">,
  items: readonly PlanItem[],
  times: readonly PlanTime[]
): ServicePart[] | null => {
  const own = new Set(serviceTimes.map((time) => time.getTime()));
  const parts = servicePartsOf(items, times) ?? [];
  const ownParts = parts.filter(({ time }) => own.has(time.startsAt.getTime()));
  return ownParts.length === 0 || ownParts.length === parts.length
    ? null
    : ownParts;
};

/**
 * What the person is there for: only their own services' items when the order holds several, such
 * as the evening's for someone who sings only then. Never the warm-up, which takes no learning.
 */
export const itemsToLearn = (
  plan: Pick<ScheduledPlan, "serviceTimes">,
  items: readonly PlanItem[],
  times: readonly PlanTime[]
): readonly PlanItem[] => {
  const warmUpId = warmUpIdOf(items);
  const needed =
    ownPartsOf(plan, items, times)?.flatMap((part) => part.items) ?? items;
  return needed.filter(({ id }) => id !== warmUpId);
};

/** The songs taken off the plan; none when they may have been another service's, not theirs. */
export const removedToLearn = (
  plan: Pick<ScheduledPlan, "serviceTimes">,
  items: readonly PlanItem[],
  times: readonly PlanTime[],
  seen: SeenSongs
): readonly RemovedSong[] =>
  ownPartsOf(plan, items, times) === null ? removedSongs(seen) : [];

interface SongDay {
  readonly date: Date;
  /** Every key it is in that day, usually one; empty while none is chosen. */
  readonly keys: readonly string[];
  /** Kept in reserve that day, so it may not be sung. */
  readonly isBackup: boolean;
  /** What changed that day since the person last looked, where that is remembered. */
  readonly seen?: SeenSong;
}

export interface SongToLearn extends SongDay {
  /** Null for a song typed into the plan without picking one from the library. */
  readonly songId: string | null;
  readonly arrangementId: string | null;
  /** The key to open it in: the first of the day's. */
  readonly keyId: string | null;
  readonly title: string;
  /** Later days with the same song. */
  readonly again: readonly SongDay[];
}

export interface SongsToLearnDay {
  readonly dayKey: string;
  readonly date: Date;
  readonly songs: readonly SongToLearn[];
  /** Songs taken off that day's plans since the person last looked. */
  readonly removed: readonly RemovedSong[];
}

type PlanWithItems = Pick<ScheduledPlan, "sortDate"> & {
  readonly items: readonly PlanItem[];
  readonly seen?: SeenSongs;
  /** The songs taken off it since, where the screen says so. */
  readonly removed?: readonly RemovedSong[];
};

interface FoundDay {
  readonly date: Date;
  readonly keys: Set<string>;
  isBackup: boolean;
  seen: SeenSong | undefined;
}

interface FoundSong {
  readonly item: PlanItem;
  readonly days: Map<string, FoundDay>;
}

/** Songs taken off each day's plans, unless another service that day still has them to learn. */
const removedByDay = (
  plans: readonly PlanWithItems[],
  found: ReadonlyMap<string, FoundSong>,
  orgTimeZone: string
) => {
  const days = new Map<string, { date: Date; songs: RemovedSong[] }>();
  for (const { sortDate, removed = [] } of plans) {
    const dayKey = formatCalendarDayInTimeZone(sortDate, orgTimeZone);
    const day = days.get(dayKey) ?? { date: sortDate, songs: [] };
    const named = new Set(day.songs.map(({ ref }) => ref));
    const gone = removed.filter(
      ({ ref }) => !named.has(ref) && found.get(ref)?.days.has(dayKey) !== true
    );
    if (gone.length > 0) {
      days.set(dayKey, { ...day, songs: [...day.songs, ...gone] });
    }
  }
  return days;
};

/** Each day's songs with the ones removed; a day may have only those. Soonest first. */
const withRemoved = (
  days: ReadonlyMap<string, { date: Date; songs: SongToLearn[] }>,
  removed: ReturnType<typeof removedByDay>
): SongsToLearnDay[] =>
  [...new Map<string, { date: Date }>([...removed, ...days])]
    .map(([dayKey, { date }]) => ({
      dayKey,
      date,
      songs: (days.get(dayKey)?.songs ?? []).toSorted(
        (a, b) => Number(a.isBackup) - Number(b.isBackup)
      ),
      removed: removed.get(dayKey)?.songs ?? [],
    }))
    .toSorted((a, b) => a.date.getTime() - b.date.getTime());

/** Songs by the day they are first needed, soonest first, in the order they are played, backups last. */
export const songsToLearn = (
  plans: readonly PlanWithItems[],
  orgTimeZone: string
): SongsToLearnDay[] => {
  const songs = new Map<string, FoundSong>();
  for (const { sortDate, items, seen } of plans.toSorted(
    (a, b) => a.sortDate.getTime() - b.sortDate.getTime()
  )) {
    const dayKey = formatCalendarDayInTimeZone(sortDate, orgTimeZone);
    const spares = sparesOf(items);
    for (const item of items) {
      if (item.itemType !== "song") {
        continue;
      }
      const id = songRefOf(item);
      const song: FoundSong = songs.get(id) ?? { item, days: new Map() };
      songs.set(id, song);
      const day: FoundDay = song.days.get(dayKey) ?? {
        date: sortDate,
        keys: new Set(),
        isBackup: true,
        seen: undefined,
      };
      song.days.set(dayKey, day);
      day.isBackup &&= spares.get(item.id) === "Backup";
      // Of two services on one day, the one that changed is the one to tell about.
      if (day.seen === undefined || day.seen.change === null) {
        day.seen = seen === undefined ? undefined : seenItemOf(item, seen);
      }
      const key = keyLabelOf(item.key);
      if (key !== null) {
        day.keys.add(key);
      }
    }
  }

  const days = new Map<string, { date: Date; songs: SongToLearn[] }>();
  for (const { item, days: songDays } of songs.values()) {
    const [first, ...later] = songDays;
    if (first === undefined) {
      continue;
    }
    const [dayKey, { date, keys, isBackup, seen }] = first;
    const day = days.get(dayKey) ?? { date, songs: [] };
    days.set(dayKey, day);
    day.songs.push({
      songId: item.song?.id ?? null,
      arrangementId: item.arrangement?.id ?? null,
      keyId: item.key?.id ?? null,
      title: item.title,
      date,
      keys: [...keys],
      isBackup,
      seen,
      again: later.map(([, next]) => ({
        date: next.date,
        keys: [...next.keys],
        isBackup: next.isBackup,
        seen: next.seen,
      })),
    });
  }
  return withRemoved(days, removedByDay(plans, songs, orgTimeZone));
};

const keysLabel = (keys: readonly string[]): string => keys.join(" and ");

/** The key a later day had when the person last looked; null when it is the same. */
const formerKeyOf = ({ seen }: SongDay): string | null =>
  seen?.change?.before?.key ?? null;

/** Whether a later day's key changed since the person last looked. */
export const hasLaterChange = ({ again }: Pick<SongToLearn, "again">) =>
  again.some((day) => formerKeyOf(day) !== null);

/**
 * "Also Jan 4, Jan 11", or with each day's key once any differs: "Also Jan 4 in A". A key that
 * changed since the last look says so: "Also Jan 4 in A (was G)", and so does a day it is only a
 * backup, or no longer is: "Also Jan 4 as a backup".
 */
export const songAgainNote = (
  { keys, isBackup, again }: SongToLearn,
  formatDay: (date: Date) => string
): string | null => {
  if (again.length === 0) {
    return null;
  }
  const usual = keysLabel(keys);
  const saysKeys = again.some(
    (day) =>
      day.keys.length > 0 &&
      (keysLabel(day.keys) !== usual || formerKeyOf(day) !== null)
  );
  const roleOf = (day: SongDay): string => {
    if (day.isBackup === isBackup) {
      return "";
    }
    return day.isBackup ? " as a backup" : " in the set";
  };
  const days = again.map((day) => {
    const label = `${formatDay(day.date)}${roleOf(day)}`;
    if (!saysKeys || day.keys.length === 0) {
      return label;
    }
    const former = formerKeyOf(day);
    const inKey = `${label} in ${keysLabel(day.keys)}`;
    return former === null ? inKey : `${inKey} (was ${former})`;
  });
  return `Also ${days.join(", ")}`;
};

/** Whether the church played it before today; its history also holds the plans ahead. */
export const wasPlayedBefore = (
  history: readonly { readonly sortDate: Date }[],
  todayKey: string,
  orgTimeZone: string
): boolean =>
  history.some(
    ({ sortDate }) =>
      formatCalendarDayInTimeZone(sortDate, orgTimeZone) < todayKey
  );

/**
 * Whether the days listed hold each of a plan's songs, under whichever day first needs it, and say
 * which were removed.
 */
export const listsEverySong = (
  days: readonly SongsToLearnDay[],
  items: readonly PlanItem[],
  removed: readonly RemovedSong[] = []
): boolean => {
  const listed = new Set(
    days.flatMap((day) => [
      ...day.songs.map(({ songId, title }) => songId ?? `title:${title}`),
      ...day.removed.map(({ ref }) => ref),
    ])
  );
  return (
    items.every(
      (item) => item.itemType !== "song" || listed.has(songRefOf(item))
    ) && removed.every(({ ref }) => listed.has(ref))
  );
};

/** A plan the person was or is on, in one position. Never one they declined. */
export interface OwnPlan {
  readonly planId: string;
  readonly teamName: string;
  readonly status: "confirmed" | "pending";
}

interface PastSong {
  readonly planId: string | null;
  readonly sortDate: Date;
  readonly startingKey: string | null;
}

/** A key's name however it was typed, so A# and Bb are the same one. */
const startingKeyOf = (key: string): string => {
  const parsed = parseMusicalKey(key);
  return parsed === null ? key : keyName(parsed);
};

/**
 * What the song is to this person: one they weren't on for in the past year, or one they last did
 * in another key. Null when it is neither, or when their past doesn't say.
 */
export const ownSongNote = (
  { keys }: Pick<SongToLearn, "keys">,
  history: {
    readonly entries: readonly PastSong[];
    readonly truncated: boolean;
  },
  own: {
    /** Every plan of the past year, and the ones ahead. */
    readonly plans: readonly OwnPlan[];
    /** The ones ahead, which say what teams the person is on now. */
    readonly aheadPlanIds: ReadonlySet<string>;
  },
  todayKey: string,
  orgTimeZone: string,
  formatDay: (date: Date) => string
): string | null => {
  const past = history.entries
    .filter(
      ({ sortDate }) =>
        formatCalendarDayInTimeZone(sortDate, orgTimeZone) < todayKey
    )
    .toSorted((a, b) => b.sortDate.getTime() - a.sortDate.getTime());
  const teams = new Set(
    own.plans.flatMap(({ planId, teamName }) =>
      own.aheadPlanIds.has(planId) ? [teamName] : []
    )
  );
  const ownIds = new Set(own.plans.map(({ planId }) => planId));
  // Only a plan they said yes to, on a team they are on now: someone at the sound desk last year
  // hasn't played it in G.
  const playedIds = new Set(
    own.plans.flatMap(({ planId, teamName, status }) =>
      status === "confirmed" && teams.has(teamName) ? [planId] : []
    )
  );
  const wasOn = past.some(
    ({ planId }) => planId === null || ownIds.has(planId)
  );
  if (!wasOn) {
    // Someone who has never served knows that every song is new to them.
    const hasServed = own.plans.some(
      ({ planId }) => !own.aheadPlanIds.has(planId)
    );
    return past.length > 0 && !history.truncated && hasServed
      ? "Your first time in a year"
      : null;
  }
  const last = past.find(
    ({ planId }) => planId !== null && playedIds.has(planId)
  );
  if (last === undefined || last.startingKey === null || keys.length === 0) {
    return null;
  }
  const lastKey = startingKeyOf(last.startingKey);
  return keys.some((key) => startingKeyOf(key) === lastKey)
    ? null
    : `You last did this in ${lastKey}, ${formatDay(last.sortDate)}`;
};

/**
 * What the past year says about a song: that the church hasn't sung it, else what `ownSongNote`
 * says once the person's own plans are read. Null while there is nothing to say.
 */
export const pastSongNote = (
  song: Parameters<typeof ownSongNote>[0],
  history: Parameters<typeof ownSongNote>[1] | undefined,
  own: Parameters<typeof ownSongNote>[2] | null,
  todayKey: string,
  orgTimeZone: string,
  formatDay: (date: Date) => string
): string | null => {
  if (history === undefined) {
    return null;
  }
  if (!wasPlayedBefore(history.entries, todayKey, orgTimeZone)) {
    return "Not sung in the past year";
  }
  return own === null
    ? null
    : ownSongNote(song, history, own, todayKey, orgTimeZone, formatDay);
};
