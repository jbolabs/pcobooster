/** When a coming plan's songs were sung before it, read behind everything on screen. */
import {
  readRetryDelay,
  retryTransientReadFailure,
} from "@pcobooster/client/query";
import { createQuietReads, inTurn } from "@pcobooster/client/quiet-reads";
import { earlierPlaysOf } from "@pcobooster/planning-center-models/earlier-plays";
import type { EarlierPlays } from "@pcobooster/planning-center-models/earlier-plays";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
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
import { useClock, useOrgTimeZone } from "../../../lib/environment";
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

/** Undefined for a past plan, and for someone who can't change it. */
export const useEarlierPlays = (
  items: readonly PlanItem[],
  planDate: Date | null,
  canEdit: boolean
): EarlierPlays | undefined => {
  const context = useProductClient();
  const cache = useQueryClient();
  const timeZone = useOrgTimeZone();
  const now = useClock().now();
  const isWanted =
    canEdit && planDate !== null && planDate.getTime() > now.getTime();
  const songIds = isWanted
    ? [
        ...new Set(
          items.flatMap(({ song }) => (song === null ? [] : [song.id]))
        ),
      ].toSorted()
    : [];
  const { data } = useVisibleQuery({
    ...historiesQuery(context, cache, songIds),
    enabled: songIds.length > 0,
  });
  const histories = useMemo(
    () => new Map(data?.map(({ songId, history }) => [songId, history])),
    [data]
  );
  return isWanted ? earlierPlaysOf(histories, planDate, timeZone) : undefined;
};
