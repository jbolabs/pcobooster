import { inTurn } from "@pcobooster/client/quiet-reads";
import { earlierPlaysOf } from "@pcobooster/planning-center-models/earlier-plays";
import type { EarlierPlays } from "@pcobooster/planning-center-models/earlier-plays";
import {
  buildPlanInsights,
  newSongItems,
} from "@pcobooster/planning-center-models/plan-set-insights";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createSongHistoryQueryOptions } from "@/hooks/use-song-history";
import { queryKeys } from "@/lib/query-keys";
import { readQuietly } from "@/lib/read-quietly";
import { isUpcoming } from "@/lib/schedule/upcoming";

const STALE_TIME_MS = 10 * 60 * 1000;

/** Several songs' histories, read one at a time behind everything on screen. */
export const useSongHistories = (songIds: readonly string[]) => {
  const queryClient = useQueryClient();
  const ids = [...new Set(songIds)].toSorted();
  const { data } = useQuery({
    queryKey: queryKeys.songHistories(ids),
    queryFn: async ({ signal }) =>
      await inTurn(ids, async (songId) => ({
        songId,
        history: await readQuietly(
          queryClient,
          createSongHistoryQueryOptions(songId),
          signal
        ),
      })),
    enabled: ids.length > 0,
    staleTime: STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });
  return useMemo(
    () => new Map(data?.map(({ songId, history }) => [songId, history])),
    [data]
  );
};

/** When a coming plan's songs were sung before it, for someone who can still change them. */
const useEarlierPlays = (
  items: readonly PlanItem[] | undefined,
  planDate: Date | null,
  canEdit: boolean
): EarlierPlays | undefined => {
  const timeZone = useOrganizationTimeZone();
  const wanted =
    canEdit && planDate !== null && isUpcoming(planDate.toISOString());
  const histories = useSongHistories(
    wanted
      ? (items ?? []).flatMap(({ song }) => (song === null ? [] : [song.id]))
      : []
  );
  return wanted ? earlierPlaysOf(histories, planDate, timeZone) : undefined;
};

/** What stands out about a plan's songs: hard key changes, recent repeats and new ones. */
export const usePlanInsights = (
  items: readonly PlanItem[],
  planDate: Date | null,
  canEdit: boolean
) =>
  buildPlanInsights(items, planDate, useEarlierPlays(items, planDate, canEdit));

/** Only the new ones; empty until their histories have been read. */
export const usePlanNewSongs = (
  items: readonly PlanItem[] | undefined,
  planDate: Date | null,
  canEdit: boolean
) => newSongItems(items ?? [], useEarlierPlays(items, planDate, canEdit));
