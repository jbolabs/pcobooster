import { callForQuery } from "@pcobooster/client/query";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";
import { useQuery } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";
import { useCallback } from "react";

import { useHydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import {
  normalizeSongSearchQuery,
  readCachedSongSearch,
  writeCachedSongSearch,
} from "@/lib/song-search-cache";
import { productClient } from "@/product-client";

const SONG_SEARCH_STALE_TIME_MS = 5 * 60 * 1000;

export const createSongSearchQueryOptions = (query: string) => {
  const trimmedQuery = normalizeSongSearchQuery(query);
  return {
    queryKey: queryKeys.songSearch(trimmedQuery),
    queryFn: async (
      context: QueryFunctionContext
    ): Promise<SongCatalogEntry[]> => {
      if (!trimmedQuery) {
        return [];
      }

      const songs = await callForQuery(context, productClient, (api) =>
        api.songs.search({ query: { query: trimmedQuery } })
      );
      writeCachedSongSearch(trimmedQuery, songs);
      return songs;
    },
    staleTime: SONG_SEARCH_STALE_TIME_MS,
  };
};

export const useSongSearch = (query: string) => {
  const trimmedQuery = normalizeSongSearchQuery(query);
  const queryKey = queryKeys.songSearch(trimmedQuery);
  const readCachedSongs = useCallback(
    () => readCachedSongSearch(trimmedQuery),
    [trimmedQuery]
  );
  useHydrateQueryFromCache(queryKey, readCachedSongs);

  return useQuery<SongCatalogEntry[]>({
    ...createSongSearchQueryOptions(trimmedQuery),
    queryKey,
    enabled: trimmedQuery.length > 0,
    placeholderData: (previousSongs) => previousSongs,
  });
};
