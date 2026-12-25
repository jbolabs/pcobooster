/** What is different on a plan since the person last looked at its songs. */
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { Equal, Schema } from "effect";

const seenSongSchema = Schema.Struct({
  key: Schema.NullOr(Schema.String),
  /** Names it once it is off the plan; missing where an older version saved it. */
  title: Schema.optional(Schema.String),
  /** The day the person first saw that it was gone; missing while it is on the plan. */
  removedOn: Schema.optional(Schema.String),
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

type SongItem = Pick<PlanItem, "itemType" | "title" | "song" | "key">;

/** Names a song across visits, with its title when it isn't one from the library. */
export const songRefOf = ({
  song,
  title,
}: Pick<SongItem, "song" | "title">): string => song?.id ?? `title:${title}`;

interface SongNow {
  readonly title: string;
  readonly key: string | null;
}

/** Each song with its key, or its keys when the plan has it more than once. */
const songsOf = (items: readonly SongItem[]): Map<string, SongNow> => {
  const songs = new Map<string, { title: string; keys: Set<string> }>();
  for (const item of items) {
    if (item.itemType !== "song") {
      continue;
    }
    const ref = songRefOf(item);
    const found = songs.get(ref) ?? { title: item.title, keys: new Set() };
    songs.set(ref, found);
    const key = keyLabelOf(item.key);
    if (key !== null) {
      found.keys.add(key);
    }
  }
  return new Map(
    [...songs].map(([ref, { title, keys }]) => [
      ref,
      {
        title,
        key: keys.size === 0 ? null : [...keys].toSorted().join(" and "),
      },
    ])
  );
};

const seeAgain = (
  known: SeenSong | undefined,
  { key, title }: SongNow,
  today: string
): SeenSong => {
  if (known === undefined) {
    return { key, title, change: { seenOn: today, before: null } };
  }
  // A change stays marked for the rest of the day it was seen, so one glance doesn't lose it.
  const change = known.change?.seenOn === today ? known.change : null;
  // While no key is chosen, the last one seen is still what the next is compared with.
  if (key === null || key === known.key) {
    return { key: known.key, title, change };
  }
  if (change !== null && change.before === null) {
    return { key, title, change };
  }
  const before = change?.before ?? { key: known.key };
  return {
    key,
    title,
    change: before.key === key ? null : { seenOn: today, before },
  };
};

/** A song no longer on the plan, kept for the day the person first sees that; then null. */
const seeGone = (known: SeenSong, today: string): SeenSong | null => {
  const { key, title, removedOn = today } = known;
  return title !== undefined && removedOn === today
    ? { key, title, removedOn, change: null }
    : null;
};

/**
 * The plan's songs as seen today, each with what changed since the last look, then the ones
 * taken off since. The first look at a plan, or at one that had no songs yet, has nothing to
 * compare with, so nothing is marked.
 */
export const seeSongs = (
  known: SeenSongs | undefined,
  items: readonly SongItem[],
  today: string
): SeenSongs => {
  const songs = songsOf(items);
  if (known === undefined || Object.keys(known).length === 0) {
    return Object.fromEntries(
      [...songs].map(([ref, song]) => [ref, { ...song, change: null }])
    );
  }
  const seen = new Map(
    [...songs].map(([ref, song]) => [ref, seeAgain(known[ref], song, today)])
  );
  for (const [ref, song] of Object.entries(known)) {
    const gone = songs.has(ref) ? null : seeGone(song, today);
    if (gone !== null) {
      seen.set(ref, gone);
    }
  }
  return Object.fromEntries(seen);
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
  const next = new Map(
    Object.entries(known).filter(
      ([ref]) => songsAfter.has(ref) || !songsBefore.has(ref)
    )
  );
  for (const [ref, song] of songsAfter) {
    const was = songsBefore.get(ref);
    if (was === undefined || was.key !== song.key) {
      next.set(ref, { ...song, change: null });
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
export const songChangeNote = (song: SeenSong | undefined): string | null => {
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

/** What changed about one item since the last look; null for anything but a song. */
export const itemChangeNote = (
  item: SongItem,
  seen: SeenSongs
): string | null =>
  item.itemType === "song" ? songChangeNote(seen[songRefOf(item)]) : null;

/**
 * The plans with one plan's songs replaced, or the same list when nothing is new to keep. Order says
 * nothing here: a query cache keeps an equal value's first order, and a difference it can't see
 * would be saved again on every render.
 */
export const withSeenSongs = (
  plans: SeenPlans,
  planId: string,
  songs: SeenSongs
): SeenPlans =>
  Equal.equals(seenSongsOf(plans, planId), songs)
    ? plans
    : [
        { planId, songs },
        ...plans.filter((plan) => plan.planId !== planId),
      ].slice(0, MAX_PLANS);
