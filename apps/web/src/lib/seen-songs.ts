import { seeSongs } from "@pcobooster/planning-center-models/seen-songs";
import type { SeenSongs } from "@pcobooster/planning-center-models/seen-songs";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { Schema } from "effect";

import { readBrowserStorage, writeBrowserStorage } from "@/lib/browser-storage";
import { storedJson } from "@/lib/stored-json";

export const SEEN_SONGS_STORAGE_KEY = "pcobooster:seen-songs";
/** Past plans are never looked at again, so the ones changed longest ago make room. */
const MAX_PLANS = 60;

const seenPlansSchema = Schema.Array(
  Schema.Struct({
    planId: Schema.String,
    songs: Schema.Record(
      Schema.String,
      Schema.Struct({
        key: Schema.NullOr(Schema.String),
        change: Schema.NullOr(
          Schema.Struct({
            seenOn: Schema.String,
            before: Schema.NullOr(
              Schema.Struct({ key: Schema.NullOr(Schema.String) })
            ),
          })
        ),
      })
    ),
  })
);

const storedSeenPlans = storedJson(seenPlansSchema);

export const parseSeenPlans = (
  stored: string | null
): ReadonlyMap<string, SeenSongs> =>
  new Map(
    storedSeenPlans.parse(stored)?.map(({ planId, songs }) => [planId, songs])
  );

const writeSeenSongs = (planId: string, songs: SeenSongs): void => {
  const plans = parseSeenPlans(readBrowserStorage(SEEN_SONGS_STORAGE_KEY));
  // Every page that lists songs calls this as it renders; most have nothing new to save.
  if (JSON.stringify(plans.get(planId)) === JSON.stringify(songs)) {
    return;
  }
  const others = [...plans].flatMap(([otherId, seen]) =>
    otherId === planId ? [] : [{ planId: otherId, songs: seen }]
  );
  const saved = storedSeenPlans.stringify(
    [{ planId, songs }, ...others].slice(0, MAX_PLANS)
  );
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
  // Read now, not from a render: before hydration ends, a render sees no storage at all.
  const known = parseSeenPlans(readBrowserStorage(SEEN_SONGS_STORAGE_KEY));
  writeSeenSongs(planId, seeSongs(known.get(planId), items, today));
};

/** Remembers the songs without marking any, for someone who is changing the plan themselves. */
export const rememberOwnSongs = (
  planId: string,
  items: readonly PlanItem[],
  today: string
): void => {
  writeSeenSongs(planId, seeSongs(undefined, items, today));
};

export const clearSeenSongs = (): void => {
  writeBrowserStorage(SEEN_SONGS_STORAGE_KEY, null);
};
