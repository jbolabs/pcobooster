import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { nearbyPlayOf } from "@pcobooster/planning-center-models/nearby-plays";
import { isWithinRest } from "@pcobooster/planning-center-models/songs-ready";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSongHistories } from "@/hooks/use-song-histories";
import { currentDate } from "@/lib/clock";

/** Enough for the rows in view; the rest say only the day. */
const HISTORIES_READ = 12;

export interface NearbyPlay {
  /** Such as "Midweek, Jan 27". */
  readonly label: string;
  readonly date: Date;
  readonly isAhead: boolean;
  /** Too close to this plan for the song to have rested. */
  readonly isWithinRest: boolean;
}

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
): ReadonlyMap<string, NearbyPlay> => {
  const timeZone = useOrganizationTimeZone();
  const now = currentDate();
  const histories = useSongHistories(
    songs.slice(0, HISTORIES_READ).map(({ id }) => id)
  );
  const dayOf = (date: Date) =>
    formatCalendarDateLabel(date, timeZone, "monthDay");
  const playOn = (date: Date, label: string): NearbyPlay => ({
    label,
    date,
    isAhead: date > now,
    isWithinRest: isWithinRest(date, plan.planDate, timeZone),
  });
  return new Map(
    songs.flatMap(({ id, lastScheduledAt }): [string, NearbyPlay][] => {
      const history = histories.get(id);
      if (history === undefined) {
        return lastScheduledAt !== null && lastScheduledAt > now
          ? [[id, playOn(lastScheduledAt, dayOf(lastScheduledAt))]]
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
          playOn(
            play.sortDate,
            play.serviceTypeId === plan.serviceTypeId ||
              play.serviceTypeName === ""
              ? day
              : `${play.serviceTypeName}, ${day}`
          ),
        ],
      ];
    })
  );
};
