import { callForQuery } from "@pcobooster/client/query";
import type { SongLibrary } from "@pcobooster/contracts/http/songs";
import { useQuery } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";

import { useHydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import {
  readSavedSongLibrary,
  writeSavedSongLibrary,
} from "@/lib/song-library-cache";
import { productClient } from "@/product-client";

/** Creation invalidates this query and advances the API catalog revision across Workers. */
const SONG_LIBRARY_STALE_TIME_MS = 10 * 60 * 1000;

export const songLibraryQueryOptions = {
  queryKey: queryKeys.songLibrary(),
  queryFn: async (context: QueryFunctionContext): Promise<SongLibrary> => {
    const library = await callForQuery(context, productClient, (api) =>
      api.songs.library()
    );
    writeSavedSongLibrary(library);
    return library;
  },
  staleTime: SONG_LIBRARY_STALE_TIME_MS,
};

/** Every visible song in the organization's library. */
export const useSongLibrary = () => {
  useHydrateQueryFromCache(
    songLibraryQueryOptions.queryKey,
    readSavedSongLibrary
  );
  return useQuery(songLibraryQueryOptions);
};
