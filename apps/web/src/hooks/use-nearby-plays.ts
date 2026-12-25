import {
  NEARBY_HISTORIES_READ,
  nearbyPlaysOf,
} from "@pcobooster/planning-center-models/song-offer";
import type { NearbyPlay } from "@pcobooster/planning-center-models/song-offer";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSongHistories } from "@/hooks/use-song-histories";
import { currentDate } from "@/lib/clock";

/** Where songs on offer are planned or were just sung nearby; the first songs' histories are read quietly. */
export const useNearbyPlays = (
  songs: readonly SongCatalogEntry[],
  plan: {
    readonly planId: string | null;
    readonly serviceTypeId: string | null;
    readonly planDate: Date;
  }
): ReadonlyMap<string, NearbyPlay> => {
  const timeZone = useOrganizationTimeZone();
  const histories = useSongHistories(
    songs.slice(0, NEARBY_HISTORIES_READ).map(({ id }) => id)
  );
  return nearbyPlaysOf(songs, histories, plan, {
    now: currentDate(),
    timeZone,
  });
};
