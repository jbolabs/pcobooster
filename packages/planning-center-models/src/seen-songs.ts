/** What is different on a plan since the person last looked at its songs. */
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { Equal, Schema } from "effect";

const seenTimeFields = {
  /** The item it was; missing where an older version saved it. */
  itemId: Schema.optional(Schema.String),
  key: Schema.NullOr(Schema.String),
  change: Schema.NullOr(
    Schema.Struct({
      /** The day the person first saw it. */
      seenOn: Schema.String,
      /** What they saw before that; null when the song wasn't on the plan. */
      before: Schema.NullOr(
        Schema.Struct({ key: Schema.NullOr(Schema.String) })
      ),
    })
  ),
};
const seenTimeSchema = Schema.Struct(seenTimeFields);
/** One of the times a plan has a song. */
type SeenTime = typeof seenTimeSchema.Type;

const seenSongSchema = Schema.Struct({
  ...seenTimeFields,
  /** Names it once it is off the plan; missing where an older version saved it. */
  title: Schema.optional(Schema.String),
  /** The day the person first saw that it was gone; missing while it is on the plan. */
  removedOn: Schema.optional(Schema.String),
  /** The later times, when the plan has it more than once. */
  repeats: Schema.optional(Schema.Array(seenTimeSchema)),
  /** Items of it the person took off themselves; a read can still list one for a moment. */
  takenOff: Schema.optional(Schema.Array(Schema.String)),
});
export type SeenSong = typeof seenSongSchema.Type;

/** One plan's songs as the person last saw them, by `songRefOf`. */
const seenSongsSchema = Schema.Record(Schema.String, seenSongSchema);
export type SeenSongs = typeof seenSongsSchema.Type;

/** Plans as this device last showed them, the one that changed most recently first. */
export const seenPlansSchema = Schema.Array(
  Schema.Struct({ planId: Schema.String, songs: seenSongsSchema })
);
export type SeenPlans = typeof seenPlansSchema.Type;

/** Past plans are never looked at again, so the ones changed longest ago make room. */
const MAX_PLANS = 60;

type SongItem = Pick<PlanItem, "id" | "itemType" | "title" | "song" | "key">;

/** Names a song across visits, with its title when it isn't one from the library. */
export const songRefOf = ({
  song,
  title,
}: Pick<SongItem, "song" | "title">): string => song?.id ?? `title:${title}`;

interface TimeNow {
  readonly itemId: string;
  readonly key: string | null;
}

interface SongNow {
  readonly title: string;
  readonly times: readonly TimeNow[];
}

/** Each song with the times the plan has it, in order. */
const songsOf = (items: readonly SongItem[]): Map<string, SongNow> => {
  const songs = new Map<string, { title: string; times: TimeNow[] }>();
  for (const item of items) {
    if (item.itemType !== "song") {
      continue;
    }
    const ref = songRefOf(item);
    const found = songs.get(ref) ?? { title: item.title, times: [] };
    songs.set(ref, found);
    found.times.push({ itemId: item.id, key: keyLabelOf(item.key) });
  }
  return songs;
};

/** Whether the person took the song off the plan themselves, every time it was there. */
const isTakenOff = ({ itemId, takenOff }: SeenSong): boolean =>
  itemId !== undefined && takenOff?.includes(itemId) === true;

/** An older version saved a repeated song once, with its keys as "A and G". */
const OLD_KEYS_SEPARATOR = " and ";

const timesOf = (song: SeenSong | undefined): readonly SeenTime[] => {
  if (song === undefined || isTakenOff(song)) {
    return [];
  }
  const { itemId, key, change, repeats = [] } = song;
  return itemId === undefined && key?.includes(OLD_KEYS_SEPARATOR) === true
    ? key
        .split(OLD_KEYS_SEPARATOR)
        .map((oldKey) => ({ key: oldKey, change: null }))
    : [{ itemId, key, change }, ...repeats];
};

const songFrom = (
  title: string,
  [first, ...repeats]: readonly SeenTime[],
  takenOff: readonly string[] = []
): SeenSong | null =>
  first === undefined
    ? null
    : {
        ...first,
        title,
        repeats: repeats.length === 0 ? undefined : repeats,
        takenOff: takenOff.length === 0 ? undefined : takenOff,
      };

/**
 * For each time a song is on the plan now, the earlier one it continues: the same item, else one
 * in the same key, else whichever is left. Undefined when it is one more than there were.
 */
const earlierTimes = <Time extends Pick<SeenTime, "itemId" | "key">>(
  earlier: readonly Time[],
  now: readonly TimeNow[]
): (Time | undefined)[] => {
  const left = new Set(earlier);
  const found = new Map<TimeNow, Time>();
  const isSame: ((time: TimeNow, other: Time) => boolean)[] = [
    (time, other) => time.itemId === other.itemId,
    (time, other) => time.key === other.key,
    () => true,
  ];
  for (const matches of isSame) {
    for (const time of now) {
      const match = found.has(time)
        ? undefined
        : [...left].find((other) => matches(time, other));
      if (match !== undefined) {
        left.delete(match);
        found.set(time, match);
      }
    }
  }
  return now.map((time) => found.get(time));
};

const seeTime = (
  known: SeenTime | undefined,
  { itemId, key }: TimeNow,
  today: string
): SeenTime => {
  if (known === undefined) {
    return { itemId, key, change: { seenOn: today, before: null } };
  }
  // A change stays marked for the rest of the day it was seen, so one glance doesn't lose it.
  const change = known.change?.seenOn === today ? known.change : null;
  // While no key is chosen, the last one seen is still what the next is compared with.
  if (key === null || key === known.key) {
    return { itemId, key: known.key, change };
  }
  if (change !== null && change.before === null) {
    return { itemId, key, change };
  }
  const before = change?.before ?? { key: known.key };
  return {
    itemId,
    key,
    change: before.key === key ? null : { seenOn: today, before },
  };
};

/** One song as seen today; with `onlyItemId`, its other times stay as they were known. */
const seeSongAgain = (
  known: SeenSong | undefined,
  { title, times }: SongNow,
  today: string,
  onlyItemId?: string
): SeenSong | null => {
  const knownTimes = timesOf(known);
  const earlier = earlierTimes(knownTimes, times);
  // An older version didn't say how often it saw a key, so another time in it may be no news.
  const oldKeys = new Set(
    knownTimes.flatMap(({ itemId, key }) => (itemId === undefined ? [key] : []))
  );
  return songFrom(
    title,
    times.flatMap((time, index) => {
      const before = earlier[index];
      if (onlyItemId !== undefined && time.itemId !== onlyItemId) {
        return before === undefined ? [] : [before];
      }
      return before === undefined && oldKeys.has(time.key)
        ? [{ ...time, change: null }]
        : [seeTime(before, time, today)];
    }),
    known?.takenOff
  );
};

/** A song no longer on the plan, kept for the day the person first sees that; then null. */
const seeGone = (known: SeenSong, today: string): SeenSong | null => {
  const { key, title, removedOn = today } = known;
  return title !== undefined && removedOn === today
    ? { key, title, removedOn, change: null }
    : null;
};

/** The items without those the person took off themselves, which a late read can still list. */
const withoutTakenOff = (
  known: SeenSongs,
  items: readonly SongItem[]
): readonly SongItem[] => {
  const takenOff = new Set(
    Object.values(known).flatMap((song) => song.takenOff ?? [])
  );
  return items.filter(({ id }) => !takenOff.has(id));
};

/** Whether there is nothing to compare with: a new plan, or one that had no songs yet. */
const isFirstLook = (known: SeenSongs): boolean =>
  Object.values(known).every(isTakenOff);

/**
 * The plan's songs as seen today, each with what changed since the last look, then the ones
 * taken off since. The first look at a plan, or at one that had no songs yet, has nothing to
 * compare with, so nothing is marked.
 */
export const seeSongs = (
  lastLook: SeenSongs | undefined,
  items: readonly SongItem[],
  today: string
): SeenSongs => {
  const known = lastLook ?? {};
  const songs = songsOf(withoutTakenOff(known, items));
  const isFirst = isFirstLook(known);
  const seen = new Map<string, SeenSong>();
  for (const [ref, song] of songs) {
    const next = isFirst
      ? songFrom(
          song.title,
          song.times.map((time) => ({ ...time, change: null }))
        )
      : seeSongAgain(known[ref], song, today);
    if (next !== null) {
      seen.set(ref, next);
    }
  }
  for (const [ref, song] of Object.entries(known)) {
    if (songs.has(ref)) {
      continue;
    }
    const gone = isTakenOff(song) ? song : seeGone(song, today);
    if (gone !== null) {
      seen.set(ref, gone);
    }
  }
  return Object.fromEntries(seen);
};

/**
 * What the person knows once they have looked at one item, as when practicing a song: every other
 * change is still news. On the first look at a plan, all of it is what the next look compares with.
 */
export const seeOneSong = (
  lastLook: SeenSongs | undefined,
  items: readonly SongItem[],
  itemId: string,
  today: string
): SeenSongs => {
  const known = lastLook ?? {};
  if (isFirstLook(known)) {
    return seeSongs(known, items, today);
  }
  const present = withoutTakenOff(known, items);
  const item = present.find(({ id }) => id === itemId);
  const ref = item === undefined ? null : songRefOf(item);
  const song = ref === null ? undefined : songsOf(present).get(ref);
  if (ref === null || song === undefined) {
    return known;
  }
  const seen = seeSongAgain(known[ref], song, today, itemId);
  return seen === null ? known : { ...known, [ref]: seen };
};

/** One song as the person knows it after changing it themselves; null when it is still news. */
const knowOwnSong = (
  known: SeenSong | undefined,
  before: SongNow | undefined,
  after: SongNow | undefined
): SeenSong | null => {
  const was = before?.times ?? [];
  const now = after?.times ?? [];
  const nowIds = new Set(now.map(({ itemId }) => itemId));
  const takenOff = [
    ...new Set([
      ...(known?.takenOff ?? []),
      ...was.map(({ itemId }) => itemId),
    ]),
  ].filter((itemId) => !nowIds.has(itemId));
  const [firstGone] = was;
  if (after === undefined) {
    return before === undefined || firstGone === undefined
      ? (known ?? null)
      : { ...firstGone, title: before.title, change: null, takenOff };
  }
  const knownTimes = earlierTimes(timesOf(known), was);
  const earlier = earlierTimes(was, now);
  return songFrom(
    after.title,
    now.flatMap((time, index): SeenTime[] => {
      const old = earlier[index];
      if (old === undefined || old.key !== time.key) {
        return [{ ...time, change: null }];
      }
      // Untouched, so whatever someone else changed about it is still news.
      const knownTime = knownTimes[was.indexOf(old)];
      return knownTime === undefined
        ? []
        : [{ ...knownTime, itemId: time.itemId }];
    }),
    takenOff
  );
};

/**
 * What the person knows of a plan's songs once they changed its items themselves: their own
 * change is nothing to tell them about, and any other change still is.
 */
export const knowOwnChange = (
  known: SeenSongs,
  before: readonly SongItem[],
  after: readonly SongItem[]
): SeenSongs => {
  const songsBefore = songsOf(before);
  const songsAfter = songsOf(after);
  const next = new Map(Object.entries(known));
  for (const ref of new Set([...songsBefore.keys(), ...songsAfter.keys()])) {
    const was = songsBefore.get(ref);
    const now = songsAfter.get(ref);
    if (JSON.stringify(was?.times) === JSON.stringify(now?.times)) {
      continue;
    }
    const song = knowOwnSong(known[ref], was, now);
    if (song === null) {
      next.delete(ref);
    } else {
      next.set(ref, song);
    }
  }
  return Object.fromEntries(next);
};

export interface RemovedSong {
  readonly ref: string;
  readonly title: string;
}

/** The songs taken off the plan since the person last looked. */
export const removedSongs = (seen: SeenSongs): RemovedSong[] =>
  Object.entries(seen).flatMap(([ref, { title, removedOn }]) =>
    title === undefined || removedOn === undefined ? [] : [{ ref, title }]
  );

/** "Grace was removed", "Grace and Mercy were removed", or null with none. */
export const removedSongsNote = (
  songs: readonly Pick<RemovedSong, "title">[]
): string | null => {
  const titles = songs.map(({ title }) => title);
  const last = titles.pop();
  if (last === undefined) {
    return null;
  }
  return titles.length === 0
    ? `${last} was removed`
    : `${titles.join(", ")} and ${last} were removed`;
};

/** "Added", "Now in A, was G", or null when the song is as it was. */
export const songChangeNote = (
  song: Pick<SeenSong, "key" | "change"> | undefined
): string | null => {
  if (song === undefined || song.change === null) {
    return null;
  }
  const { before } = song.change;
  if (before === null) {
    return "Added";
  }
  return before.key === null
    ? `Now in ${song.key ?? ""}`
    : `Now in ${song.key ?? ""}, was ${before.key}`;
};

export const seenSongsOf = (
  plans: SeenPlans,
  planId: string
): SeenSongs | undefined => plans.find((plan) => plan.planId === planId)?.songs;

/** An item's song as last seen, that very time of it when the plan has it more than once. */
export const seenItemOf = (
  item: Pick<SongItem, "id" | "song" | "title">,
  seen: SeenSongs
): SeenSong | undefined => {
  const song = seen[songRefOf(item)];
  const repeat = song?.repeats?.find(({ itemId }) => itemId === item.id);
  return song === undefined || repeat === undefined
    ? song
    : { ...song, ...repeat };
};

/** What changed about one item since the last look; null for anything but a song. */
export const itemChangeNote = (
  item: SongItem,
  seen: SeenSongs
): string | null =>
  item.itemType === "song" ? songChangeNote(seenItemOf(item, seen)) : null;

/** How many of the plan's songs would carry a mark, and how many were taken off. */
export const changedSongCount = (
  items: readonly SongItem[],
  seen: SeenSongs
): number =>
  items.filter((item) => itemChangeNote(item, seen) !== null).length +
  removedSongs(seen).length;

const storedSongs = Schema.fromJsonString(seenSongsSchema);
const encodeSongs = Schema.encodeSync(storedSongs);
const decodeSongs = Schema.decodeSync(storedSongs);

/**
 * Whether two looks save the same thing. A query cache keeps an equal value's first field order and
 * storage drops undefined fields; taking either for something new would save it again on every
 * render.
 */
const savesTheSame = (
  known: SeenSongs | undefined,
  songs: SeenSongs
): boolean =>
  known !== undefined &&
  Equal.equals(
    decodeSongs(encodeSongs(known)),
    decodeSongs(encodeSongs(songs))
  );

/** The plans with one plan's songs replaced, or the same list when nothing is new to keep. */
export const withSeenSongs = (
  plans: SeenPlans,
  planId: string,
  songs: SeenSongs
): SeenPlans =>
  savesTheSame(seenSongsOf(plans, planId), songs)
    ? plans
    : [
        { planId, songs },
        ...plans.filter((plan) => plan.planId !== planId),
      ].slice(0, MAX_PLANS);
