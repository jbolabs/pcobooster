/** What is different on a plan since the person last looked at its songs. */
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { Schema } from "effect";

const seenSongSchema = Schema.Struct({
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

/** Each song's key, or its keys when the plan has it more than once. */
const keysOf = (items: readonly SongItem[]): Map<string, string | null> => {
  const keys = new Map<string, Set<string>>();
  for (const item of items) {
    if (item.itemType !== "song") {
      continue;
    }
    const ref = songRefOf(item);
    const found = keys.get(ref) ?? new Set<string>();
    keys.set(ref, found);
    const key = keyLabelOf(item.key);
    if (key !== null) {
      found.add(key);
    }
  }
  return new Map(
    [...keys].map(([ref, found]) => [
      ref,
      found.size === 0 ? null : [...found].toSorted().join(" and "),
    ])
  );
};

const seeAgain = (
  known: SeenSong | undefined,
  key: string | null,
  today: string
): SeenSong => {
  if (known === undefined) {
    return { key, change: { seenOn: today, before: null } };
  }
  // A change stays marked for the rest of the day it was seen, so one glance doesn't lose it.
  const change = known.change?.seenOn === today ? known.change : null;
  // While no key is chosen, the last one seen is still what the next is compared with.
  if (key === null || key === known.key) {
    return { key: known.key, change };
  }
  if (change !== null && change.before === null) {
    return { key, change };
  }
  const before = change?.before ?? { key: known.key };
  return {
    key,
    change: before.key === key ? null : { seenOn: today, before },
  };
};

/**
 * The plan's songs as seen today, each with what changed since the last look. The first look at a
 * plan, or at one that had no songs yet, has nothing to compare with, so nothing is marked.
 */
export const seeSongs = (
  known: SeenSongs | undefined,
  items: readonly SongItem[],
  today: string
): SeenSongs => {
  const isFirstLook = known === undefined || Object.keys(known).length === 0;
  return Object.fromEntries(
    [...keysOf(items)].map(([ref, key]) => [
      ref,
      isFirstLook ? { key, change: null } : seeAgain(known[ref], key, today),
    ])
  );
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

/** The plans with one plan's songs replaced, or the same list when nothing is new to keep. */
export const withSeenSongs = (
  plans: SeenPlans,
  planId: string,
  songs: SeenSongs
): SeenPlans =>
  JSON.stringify(seenSongsOf(plans, planId)) === JSON.stringify(songs)
    ? plans
    : [
        { planId, songs },
        ...plans.filter((plan) => plan.planId !== planId),
      ].slice(0, MAX_PLANS);
