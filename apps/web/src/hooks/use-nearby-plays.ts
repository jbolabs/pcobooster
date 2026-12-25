import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { nearbyPlayOf } from "@pcobooster/planning-center-models/nearby-plays";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSongHistories } from "@/hooks/use-song-histories";
import { currentDate } from "@/lib/clock";

/** Enough for the rows in view; the rest say only the day. */
const HISTORIES_READ = 12;

/**
 * Where songs on offer are planned or were just sung besides this plan, such as
 * "Midweek, Jan 27". The library knows only the day; which service it is comes from the first
 * songs' histories, read quietly.
 */
export const useNearbyPlays = (
  songs: readonly SongCatalogEntry[],
  plan: {
    readonly planId: string | null;
    readonly serviceTypeId: string | null;
    readonly planDate: Date;
  }
): ReadonlyMap<string, string> => {
  const timeZone = useOrganizationTimeZone();
  const now = currentDate();
  const histories = useSongHistories(
    songs.slice(0, HISTORIES_READ).map(({ id }) => id)
  );
  const dayOf = (date: Date) =>
    formatCalendarDateLabel(date, timeZone, "monthDay");
  return new Map(
    songs.flatMap(({ id, lastScheduledAt }): [string, string][] => {
      const history = histories.get(id);
      if (history === undefined) {
        return lastScheduledAt !== null && lastScheduledAt > now
          ? [[id, dayOf(lastScheduledAt)]]
          : [];
      }
      const play = nearbyPlayOf(history.entries, plan, now);
      if (play === null) {
        return [];
      }
      const day = dayOf(play.sortDate);
      return [
        [
          id,
          play.serviceTypeId === plan.serviceTypeId ||
          play.serviceTypeName === ""
            ? day
            : `${play.serviceTypeName}, ${day}`,
        ],
      ];
    })
  );
};
