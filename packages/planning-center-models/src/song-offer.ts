/** The songs shown before anything is typed when adding one to a plan, and where each is sung nearby. */
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { nearbyPlayOf } from "@pcobooster/planning-center-models/nearby-plays";
import type { ScheduledPlay } from "@pcobooster/planning-center-models/nearby-plays";
import { isWithinRest } from "@pcobooster/planning-center-models/songs-ready";
import type { ReadySong } from "@pcobooster/planning-center-models/songs-ready";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";

/** Songs whose histories are read: enough for the rows in view. The rest say only the day. */
export const NEARBY_HISTORIES_READ = 12;

export interface SongSuggestionLists {
  readonly recentlyPlayed: readonly SongCatalogEntry[];
  readonly comingUp: readonly SongCatalogEntry[];
  readonly resting: readonly SongCatalogEntry[];
}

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
 * "Midweek, Jan 27". The library knows only the day; which service it is comes from a song's
 * history, once read.
 */
export const nearbyPlaysOf = (
  songs: readonly SongCatalogEntry[],
  histories: ReadonlyMap<
    string,
    {
      readonly entries: readonly (ScheduledPlay & {
        readonly serviceTypeName: string;
      })[];
    }
  >,
  plan: {
    readonly planId: string | null;
    readonly serviceTypeId: string | null;
    readonly planDate: Date;
  },
  { now, timeZone }: { now: Date; timeZone: string }
): ReadonlyMap<string, NearbyPlay> => {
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

/**
 * The songs in use now, whether sung last week or planned for the next. `planned` has the days
 * of those the library's own date doesn't tell about.
 */
const nearestToToday = (
  songs: readonly SongCatalogEntry[],
  planned: ReadonlyMap<string, Date>,
  now: Date
) => {
  const gap = ({ id, lastScheduledAt }: SongCatalogEntry) =>
    Math.abs(
      (planned.get(id)?.getTime() ?? lastScheduledAt?.getTime() ?? 0) -
        now.getTime()
    );
  return songs.toSorted((a, b) => gap(a) - gap(b));
};

const inUseOf = (
  { recentlyPlayed, comingUp, resting }: SongSuggestionLists,
  offered: readonly ReadySong[]
) => {
  const offeredIds = new Set(offered.map(({ song }) => song.id));
  return [...recentlyPlayed, ...comingUp, ...resting].filter(
    ({ id }) => !offeredIds.has(id)
  );
};

export interface SongOffer {
  readonly ready: readonly ReadySong[];
  readonly songs: readonly SongCatalogEntry[];
  /** Whether any of `songs` is planned on a day to come. */
  readonly hasComingUp: boolean;
}

/** Every song on offer, in the order shown before any history is read. */
export const songsOnOffer = (
  suggestions: SongSuggestionLists,
  offered: readonly ReadySong[],
  now: Date
): SongCatalogEntry[] => [
  ...offered.map(({ song }) => song),
  ...nearestToToday(inUseOf(suggestions, offered), new Map(), now),
];

/**
 * The rested songs, then the rest by how near they are. Only a song's history tells that it is
 * planned nearby, and it arrives after the list, so a song found not to have rested moves down
 * unless `heldReadyIds` keeps the rested ones where they are.
 */
export const splitSongOffer = (
  suggestions: SongSuggestionLists,
  offered: readonly ReadySong[],
  {
    nearbyPlays,
    heldReadyIds,
    now,
  }: {
    nearbyPlays: ReadonlyMap<string, NearbyPlay>;
    heldReadyIds: ReadonlySet<string> | null;
    now: Date;
  }
): SongOffer => {
  const ready = offered.filter(
    ({ song: { id } }) =>
      heldReadyIds?.has(id) ?? nearbyPlays.get(id)?.isWithinRest !== true
  );
  const readyIds = new Set(ready.map(({ song }) => song.id));
  const notRested = offered.flatMap(({ song }) =>
    readyIds.has(song.id) ? [] : [song]
  );
  const songs = nearestToToday(
    [...notRested, ...inUseOf(suggestions, offered)],
    new Map(
      notRested.flatMap(({ id }): [string, Date][] => {
        const play = nearbyPlays.get(id);
        return play === undefined ? [] : [[id, play.date]];
      })
    ),
    now
  );
  return {
    ready,
    songs,
    hasComingUp:
      suggestions.comingUp.length > 0 ||
      songs.some(({ id }) => nearbyPlays.get(id)?.isAhead === true),
  };
};

export const recentHeading = (hasComingUp: boolean): string =>
  hasComingUp ? "Recent and coming up" : "Recently sung";
