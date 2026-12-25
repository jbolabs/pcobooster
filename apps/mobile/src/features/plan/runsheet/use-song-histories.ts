/** Several songs' histories, read one at a time behind everything on screen. */
import {
  readRetryDelay,
  retryTransientReadFailure,
} from "@pcobooster/client/query";
import { createQuietReads, inTurn } from "@pcobooster/client/quiet-reads";
import {
  keepPreviousData,
  queryOptions,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { useProductClient } from "../../../app-shell/queries";
import type { ProductClientContextValue } from "../../../app-shell/queries";
import { useVisibleQuery } from "../../../app-shell/visible-queries";
import { songReads } from "./reads";

const STALE_MS = 10 * 60 * 1000;

/** One history at a time; the song's own screen shares them. */
const historiesQuery = (
  context: ProductClientContextValue,
  cache: QueryClient,
  songIds: readonly string[]
) =>
  queryOptions({
    queryKey: [context.scope, "songs.schedules", songIds] as const,
    queryFn: async ({ signal }) => {
      const { readQuietly } = createQuietReads(context.scheduler);
      return await inTurn(songIds, async (songId) => ({
        songId,
        history: await readQuietly(
          cache,
          songReads.schedule(context, songId),
          signal
        ),
      }));
    },
    staleTime: STALE_MS,
    retry: retryTransientReadFailure,
    retryDelay: readRetryDelay,
    placeholderData: keepPreviousData,
  });

export const useSongHistories = (songIds: readonly string[]) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const ids = [...new Set(songIds)].toSorted();
  const { data } = useVisibleQuery({
    ...historiesQuery(context, cache, ids),
    enabled: ids.length > 0,
  });
  return useMemo(
    () => new Map(data?.map(({ songId, history }) => [songId, history])),
    [data]
  );
};
