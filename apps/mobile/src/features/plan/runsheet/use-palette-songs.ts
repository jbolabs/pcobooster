/** The songs the Add song sheet lists: matches for what was typed, or the ones worth offering. */
import { callForQuery } from "@pcobooster/client/query";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  NEARBY_HISTORIES_READ,
  nearbyPlaysOf,
  songsOnOffer,
  splitSongOffer,
} from "@pcobooster/planning-center-models/song-offer";
import type { SongSuggestionLists } from "@pcobooster/planning-center-models/song-offer";
import {
  knownSetsOf,
  songsReadyAgain,
} from "@pcobooster/planning-center-models/songs-ready";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";
import {
  keepPreviousData,
  queryOptions,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";

import { useProductClient } from "../../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../../lib/environment";
import { planReads } from "../reads";
import type { PlanIds } from "../reads";
import { songReads } from "./reads";
import { useSongHistories } from "./use-song-histories";

const NO_SONGS: readonly SongCatalogEntry[] = [];
const NO_SUGGESTIONS: SongSuggestionLists = {
  recentlyPlayed: [],
  comingUp: [],
  resting: [],
};

export const usePaletteSongs = (
  query: string,
  { serviceTypeId, planId }: PlanIds,
  planDate: Date,
  planSongIds: ReadonlySet<string>
) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const timeZone = useOrgTimeZone();
  const now = useClock().now();
  // The rested songs shown when a finger first touched the list; they stay put from then on.
  const [heldReadyIds, setHeldReadyIds] = useState<ReadonlySet<string> | null>(
    null
  );
  const search = useQuery({
    ...songReads.search(context, query),
    enabled: query !== "",
    placeholderData: keepPreviousData,
  });
  const suggestions = useQuery(
    queryOptions({
      queryKey: [context.scope, "songs.suggestions"],
      queryFn: async (request) =>
        await callForQuery(request, context.client, (api) =>
          api.songs.suggestions()
        ),
      enabled: query === "",
    })
  );
  const lists = suggestions.data ?? NO_SUGGESTIONS;
  const offered = songsReadyAgain(
    [...lists.recentlyPlayed, ...lists.comingUp, ...lists.resting].filter(
      ({ id }) => !planSongIds.has(id)
    ),
    // Only the sets this phone has read already; choosing a song reads no more of them.
    knownSetsOf(
      {
        plansIn: (window) =>
          cache.getQueryData(
            planReads.window(context, serviceTypeId, window).queryKey
          ),
        itemsOf: (id) =>
          cache.getQueryData(
            planReads.items(context, { serviceTypeId, planId: id }).queryKey
          ),
      },
      formatCalendarDayInTimeZone(now, timeZone),
      timeZone
    ),
    { planDate, now, timeZone }
  );
  const listed =
    query === ""
      ? songsOnOffer(lists, offered, now)
      : (search.data ?? NO_SONGS);
  const nearbyPlays = nearbyPlaysOf(
    listed,
    useSongHistories(
      listed.slice(0, NEARBY_HISTORIES_READ).map(({ id }) => id)
    ),
    { planId, serviceTypeId, planDate },
    { now, timeZone }
  );
  const offer = splitSongOffer(lists, offered, {
    nearbyPlays,
    heldReadyIds,
    now,
  });
  return {
    search,
    suggestions,
    offer,
    nearbyPlays,
    hold: () => {
      setHeldReadyIds(
        (held) => held ?? new Set(offer.ready.map(({ song }) => song.id))
      );
    },
  };
};
