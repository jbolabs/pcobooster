/** Songs rested long enough to sing again, but recently enough that the team still knows them. */
import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type { SetSongs } from "@pcobooster/planning-center-models/recent-sets";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

const RESTED_DAYS = 28;
const STILL_KNOWN_DAYS = 84;
/** Few enough that the list below them stays in view. */
const MOST_OFFERED = 6;

/** One service type's sets, as far back as they have all been read. */
export interface KnownSets {
  readonly sets: readonly SetSongs[];
  /** Every set held from this day on is in `sets`; null when none before today was read. */
  readonly completeSince: string | null;
}

export interface ReadySong {
  readonly song: SongCatalogEntry;
  /** When this service sang it last, else the last time any did. */
  readonly lastSung: Date;
}

/** Whether a day is less than four weeks from the plan's, before or after. */
export const isWithinRest = (
  date: Date,
  planDate: Date,
  timeZone: string
): boolean => {
  const day = formatCalendarDayInTimeZone(date, timeZone);
  const planDay = formatCalendarDayInTimeZone(planDate, timeZone);
  return (
    day > addCalendarDaysToDayKey(planDay, -RESTED_DAYS) &&
    day < addCalendarDaysToDayKey(planDay, RESTED_DAYS)
  );
};

/** The days each song is on this service's sets. */
const datesBySong = (sets: readonly SetSongs[]): Map<string, Date[]> => {
  const dates = new Map<string, Date[]>();
  for (const { plan, items } of sets) {
    const warmUpId = warmUpIdOf(items);
    for (const { id, song } of items) {
      if (song !== null && id !== warmUpId) {
        dates.set(song.id, [...(dates.get(song.id) ?? []), plan.sortDate]);
      }
    }
  }
  return dates;
};

/**
 * Songs last sung 4 to 12 weeks before the plan's day and not planned since, the longest rested
 * first. This service's own sets decide where they are read; before them, the library's last
 * date does, which can be another service's. A song any service has within four weeks of the plan
 * isn't rested.
 */
export const songsReadyAgain = (
  library: readonly SongCatalogEntry[],
  { sets, completeSince }: KnownSets,
  { planDate, now, timeZone }: { planDate: Date; now: Date; timeZone: string }
): ReadySong[] => {
  const dayOf = (date: Date) => formatCalendarDayInTimeZone(date, timeZone);
  const planDay = dayOf(planDate);
  const latest = addCalendarDaysToDayKey(planDay, -RESTED_DAYS);
  const earliest = addCalendarDaysToDayKey(planDay, -STILL_KNOWN_DAYS);
  const datesHere = datesBySong(sets);
  return library
    .flatMap((song): ReadySong[] => {
      const here = (datesHere.get(song.id) ?? []).toSorted(
        (a, b) => b.getTime() - a.getTime()
      );
      const lastSung = here[0] ?? song.lastScheduledAt;
      if (
        lastSung === null ||
        lastSung > now ||
        (song.lastScheduledAt !== null &&
          isWithinRest(song.lastScheduledAt, planDate, timeZone))
      ) {
        return [];
      }
      const day = dayOf(lastSung);
      const isElsewhere =
        here.length === 0 && completeSince !== null && day >= completeSince;
      return isElsewhere || day > latest || day < earliest
        ? []
        : [{ song, lastSung }];
    })
    .toSorted(
      (a, b) =>
        a.lastSung.getTime() - b.lastSung.getTime() ||
        a.song.title.localeCompare(b.song.title)
    )
    .slice(0, MOST_OFFERED);
};
