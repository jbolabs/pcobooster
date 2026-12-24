import { chordChartSongOutputSchema } from "@pcobooster/contracts/http/chord-charts";
import {
  songAttachmentsSchema,
  songHistorySchema,
} from "@pcobooster/contracts/http/songs";

import { createSavedAnswerCache } from "@/lib/saved-answer-cache";

/** Songs kept, a few plans' worth, so charts never crowd unsaved chart drafts out of storage. */
const SONGS_KEPT = 40;

/**
 * A song as this browser last saw it, shown only while the current one loads: pass these to
 * `useSavedPlaceholder`, which never puts them in the query cache. The chart editor reads that
 * cache, and must not start from an old chart.
 */
export const savedSongs = createSavedAnswerCache(
  "songs-v1",
  chordChartSongOutputSchema,
  { limit: SONGS_KEPT }
);

/** One arrangement's files, by `songFilesId`. */
export const savedSongFiles = createSavedAnswerCache(
  "song-files-v1",
  songAttachmentsSchema,
  { limit: SONGS_KEPT }
);

export const songFilesId = (songId: string, arrangementId: string): string =>
  `${songId}:${arrangementId}`;

export const savedSongHistory = createSavedAnswerCache(
  "song-history-v1",
  songHistorySchema,
  { limit: SONGS_KEPT }
);
