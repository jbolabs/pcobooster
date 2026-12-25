import {
  knowOwnChange,
  seenPlansSchema,
  seenSongsOf,
  seeOneSong,
  seeSongs,
  withSeenSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import type {
  SeenPlans,
  SeenSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { readBrowserStorage, writeBrowserStorage } from "@/lib/browser-storage";
import { storedJson } from "@/lib/stored-json";

export const SEEN_SONGS_STORAGE_KEY = "pcobooster:seen-songs";

const storedSeenPlans = storedJson(seenPlansSchema);

export const parseSeenPlans = (stored: string | null): SeenPlans =>
  storedSeenPlans.parse(stored) ?? [];

/** Read when it is needed, not from a render: before hydration ends, one sees no storage. */
const readSeenPlans = (): SeenPlans =>
  parseSeenPlans(readBrowserStorage(SEEN_SONGS_STORAGE_KEY));

const writeSeenSongs = (
  plans: SeenPlans,
  planId: string,
  songs: SeenSongs
): void => {
  const next = withSeenSongs(plans, planId, songs);
  // Every page that lists songs calls this as it renders; most have nothing new to save.
  const saved = next === plans ? undefined : storedSeenPlans.stringify(next);
  if (saved !== undefined) {
    writeBrowserStorage(SEEN_SONGS_STORAGE_KEY, saved);
  }
};

/** Remembers that the person looked at the plan's songs today. */
export const rememberSeenSongs = (
  planId: string,
  items: readonly PlanItem[],
  today: string
): void => {
  const plans = readSeenPlans();
  writeSeenSongs(
    plans,
    planId,
    seeSongs(seenSongsOf(plans, planId), items, today)
  );
};

/** Remembers that the person looked at one of the plan's songs today, and not at the rest. */
export const rememberSeenSong = (
  planId: string,
  items: readonly PlanItem[],
  itemId: string,
  today: string
): void => {
  const plans = readSeenPlans();
  writeSeenSongs(
    plans,
    planId,
    seeOneSong(seenSongsOf(plans, planId), items, itemId, today)
  );
};

/**
 * Remembers a change the person made themselves, so it isn't marked as news to them. A plan they
 * haven't looked at yet has nothing to compare with, and stays that way.
 */
export const rememberOwnChange = (
  planId: string,
  before: readonly PlanItem[],
  after: readonly PlanItem[]
): void => {
  const plans = readSeenPlans();
  const known = seenSongsOf(plans, planId);
  if (known !== undefined) {
    writeSeenSongs(plans, planId, knowOwnChange(known, before, after));
  }
};

const withoutItem = (
  items: readonly PlanItem[],
  itemId: string
): readonly PlanItem[] => items.filter(({ id }) => id !== itemId);

/** Remembers an item the person took off as soon as that is sent: the page may end before it is answered. */
export const rememberOwnRemoval = (
  planId: string,
  items: readonly PlanItem[],
  itemId: string
): void => {
  rememberOwnChange(planId, items, withoutItem(items, itemId));
};

/** The removal was refused, so the item is still on the plan as the person knew it. */
export const forgetOwnRemoval = (
  planId: string,
  items: readonly PlanItem[],
  itemId: string
): void => {
  rememberOwnChange(planId, withoutItem(items, itemId), items);
};

export const clearSeenSongs = (): void => {
  writeBrowserStorage(SEEN_SONGS_STORAGE_KEY, null);
};
