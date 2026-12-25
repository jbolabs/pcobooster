/** Songs rested long enough to sing again, but recently enough that the team still knows them. */
import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import {
  setSongsOf,
  setWindows,
  songsSung,
  splitSets,
} from "@pcobooster/planning-center-models/recent-sets";
import type {
  DatedPlan,
  SetSongs,
  SetWindow,
} from "@pcobooster/planning-center-models/recent-sets";
import type {
  Plan,
  PlanItem,
  SongCatalogEntry,
} from "@pcobooster/planning-center-models/types";

const RESTED_DAYS = 28;
const STILL_KNOWN_DAYS = 84;
/** Few enough that the list below them stays in view. */
const MOST_OFFERED = 6;
/** As far back as a song still counts as known. */
const WINDOWS_BACK = 3;

/** One service type's sets, as far back as they have all been read. */
export interface KnownSets {
  readonly sets: readonly SetSongs[];
  /** Every set held from this day on is in `sets`; null when none before today was read. */
  readonly completeSince: string | null;
}

/** The sets already read around today; what `plansIn` and `itemsOf` don't have stays unread. */
export const knownSetsOf = (
  {
    plansIn,
    itemsOf,
  }: {
    plansIn: (window: SetWindow) => readonly Plan[] | undefined;
    itemsOf: (planId: string) => readonly PlanItem[] | undefined;
  },
  todayKey: string,
  timeZone: string
): KnownSets => {
  const setOf = (plan: DatedPlan): SetSongs[] => {
    const items = itemsOf(plan.id);
    return items === undefined ? [] : [{ plan, items }];
  };
  const sets: SetSongs[] = [];
  let completeSince: string | null = null;
  let isComplete = true;
  for (const window of setWindows(todayKey, WINDOWS_BACK, {
    monthAfter: true,
  })) {
    const plans = plansIn(window);
    const { upcoming, past } = splitSets(plans ?? [], todayKey, timeZone);
    sets.push(...upcoming.flatMap(setOf));
    if (window.startDay < todayKey) {
      const held = past.flatMap(setOf);
      isComplete &&= plans !== undefined && held.length === past.length;
      if (isComplete) {
        sets.push(...held);
        completeSince = window.startDay;
      }
    }
  }
  return { sets, completeSince };
};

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

/** The days each song is sung on this service's sets, latest first. */
const datesBySong = (sets: readonly SetSongs[]): Map<string, Date[]> => {
  const dates = new Map<string, Date[]>();
  for (const { plan, items } of sets.toSorted(
    (a, b) => b.plan.sortDate.getTime() - a.plan.sortDate.getTime()
  )) {
    for (const { song } of songsSung(items)) {
      dates.set(song.id, [...(dates.get(song.id) ?? []), plan.sortDate]);
    }
  }
  return dates;
};

/**
 * Songs last sung 4 to 12 weeks before the plan's day and not planned since: those this
 * service has sung more than once first, since a song sung once may never have caught on, then the
 * longest rested. This service's own sets decide where they are read; before them, the library's last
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
  const daysAside = new Set(
    sets.flatMap(({ plan, items }) =>
      setSongsOf(items).spares.flatMap(({ songs }) =>
        songs.map(({ song }) => `${song?.id} ${dayOf(plan.sortDate)}`)
      )
    )
  );
  return library
    .flatMap((song) => {
      const here = datesHere.get(song.id) ?? [];
      // The library's date counts a plan that only kept the song in reserve.
      const lastAnywhere =
        song.lastScheduledAt === null ||
        daysAside.has(`${song.id} ${dayOf(song.lastScheduledAt)}`)
          ? null
          : song.lastScheduledAt;
      const lastSung = here[0] ?? lastAnywhere;
      if (
        lastSung === null ||
        lastSung > now ||
        [lastSung, lastAnywhere].some(
          (date) => date !== null && isWithinRest(date, planDate, timeZone)
        )
      ) {
        return [];
      }
      const day = dayOf(lastSung);
      const isElsewhere =
        here.length === 0 && completeSince !== null && day >= completeSince;
      return isElsewhere || day > latest || day < earliest
        ? []
        : [{ song, lastSung, isRegular: here.length > 1 }];
    })
    .toSorted(
      (a, b) =>
        Number(b.isRegular) - Number(a.isRegular) ||
        a.lastSung.getTime() - b.lastSung.getTime() ||
        a.song.title.localeCompare(b.song.title)
    )
    .slice(0, MOST_OFFERED)
    .map(({ song, lastSung }) => ({ song, lastSung }));
};
