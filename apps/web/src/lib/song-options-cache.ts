import { songOptionSetSchema } from "@pcobooster/contracts/http/song-schemas";
import type { SongOptionSet } from "@pcobooster/planning-center-models/types";

import { createSavedAnswerCache } from "@/lib/saved-answer-cache";
import type { SavedAnswer } from "@/lib/stored-json";

const SONGS_KEPT = 100;

const songOptions = createSavedAnswerCache(
  "song-options-v1",
  songOptionSetSchema,
  { limit: SONGS_KEPT }
);

/** The song leads, so one song's options clear together. */
const songPrefix = (songId: string): string => `${songId}:`;

export const readCachedSongOptions = (
  songId: string,
  serviceTypeId: string
): SavedAnswer<SongOptionSet> | undefined =>
  songOptions.read(`${songPrefix(songId)}${serviceTypeId}`);

export const writeCachedSongOptions = (
  songId: string,
  serviceTypeId: string,
  optionSet: SongOptionSet
): void => {
  songOptions.write(`${songPrefix(songId)}${serviceTypeId}`, optionSet);
};

/** Forgets one song's options in every service type, as after its arrangements change. */
export const clearCachedSongOptionsForSong = (songId: string): void => {
  songOptions.clear(songPrefix(songId));
};
