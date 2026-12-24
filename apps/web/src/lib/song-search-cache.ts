import { mutableArray } from "@pcobooster/contracts/http/schema";
import { songCatalogEntrySchema } from "@pcobooster/contracts/http/song-schemas";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";

import { createSavedAnswerCache } from "@/lib/saved-answer-cache";
import type { SavedAnswer } from "@/lib/stored-json";

const SEARCHES_KEPT = 50;

const searches = createSavedAnswerCache(
  "song-search-v1",
  mutableArray(songCatalogEntrySchema),
  { limit: SEARCHES_KEPT }
);

export const normalizeSongSearchQuery = (query: string): string =>
  query.trim().toLowerCase();

export const readCachedSongSearch = (
  query: string
): SavedAnswer<SongCatalogEntry[]> | undefined => {
  const normalizedQuery = normalizeSongSearchQuery(query);
  return normalizedQuery === "" ? undefined : searches.read(normalizedQuery);
};

export const writeCachedSongSearch = (
  query: string,
  songs: SongCatalogEntry[]
): void => {
  const normalizedQuery = normalizeSongSearchQuery(query);
  if (normalizedQuery !== "") {
    searches.write(normalizedQuery, songs);
  }
};

export const clearCachedSongSearch = (): void => {
  searches.clear();
};
