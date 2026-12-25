/**
 * Everything worth knowing about a few songs before choosing one: three Planning Center requests
 * per song (the song, its arrangements, and the plans that scheduled it over the past year).
 */
import { toFoundArrangement } from "@pcobooster/api/modules/assistant/song-search";
import type { FoundArrangement } from "@pcobooster/api/modules/assistant/song-search";
import { normalizeArrangements } from "@pcobooster/api/modules/planning-center/get-song-options";
import { normalizeSongCatalogEntry } from "@pcobooster/api/modules/planning-center/plan-items-shared";
import { getSongHistory } from "@pcobooster/api/modules/planning-center/song-history";
import type { SongHistoryDependencies } from "@pcobooster/api/modules/planning-center/song-history";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterSongsService } from "@pcobooster/api/planning-center/services/songs-service";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import { summarizeSongHistory } from "@pcobooster/planning-center-models/song-library";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

/** The most songs one call reads; each costs three requests. */
export const MAX_DETAILED_SONGS = 8;
const SONG_CONCURRENCY = 3;
/** Enough to see where and when a song is used without listing a whole year. */
const LISTED_PLANS = 8;

export interface SongPlanUse {
  readonly date: string;
  readonly service: string;
  readonly key: string | null;
}

export interface DetailedArrangement extends FoundArrangement {
  readonly lengthSeconds: number | null;
  readonly sequence: readonly string[];
  readonly lyrics?: string;
}

export interface DetailedSong {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly themes: string;
  readonly timesInPastYear: number;
  /** The count stopped at one page of plans, so the real number is higher. */
  readonly timesTruncated: boolean;
  /** Keys it was scheduled in, most recent first. */
  readonly keysUsed: readonly string[];
  readonly upcoming: readonly SongPlanUse[];
  readonly recent: readonly SongPlanUse[];
  readonly arrangements: readonly DetailedArrangement[];
}

export interface SongDetailsDependencies extends SongHistoryDependencies {
  readonly songs: Pick<
    PlanningCenterSongsService,
    "getSong" | "getSongArrangementsWithKeys" | "getSongSchedules"
  >;
}

const lyricsOf = (resource: PCResource | undefined): string | null => {
  const lyrics = resource?.attributes.lyrics;
  return isNonEmptyString(lyrics) ? lyrics : null;
};

const readSong = (
  songId: string,
  includeLyrics: boolean,
  now: Date,
  dependencies: SongDetailsDependencies
): Effect.Effect<DetailedSong, PlanningCenterError> =>
  Effect.gen(function* readDetails() {
    const timeZone = yield* dependencies.resolveTimeZone;
    const [resource, response, history] = yield* Effect.all(
      [
        dependencies.songs.getSong(songId),
        dependencies.songs.getSongArrangementsWithKeys(songId),
        getSongHistory(songId, now, dependencies),
      ],
      { concurrency: "unbounded" }
    );
    const song = normalizeSongCatalogEntry(resource);
    const summary = summarizeSongHistory(history.entries, now, null, now);
    const toUse = (entry: (typeof history.entries)[number]): SongPlanUse => ({
      date: formatCalendarDayInTimeZone(entry.sortDate, timeZone),
      service: entry.serviceTypeName,
      key: entry.startingKey,
    });
    const byId = new Map(response.data.map((item) => [item.id, item]));
    return {
      id: song.id,
      title: song.title,
      author: song.author,
      themes: song.themes,
      timesInPastYear: summary.timesThisYear,
      timesTruncated: history.truncated,
      keysUsed: summary.keys,
      upcoming: history.entries
        .filter(({ sortDate }) => sortDate > now)
        .toReversed()
        .slice(0, LISTED_PLANS)
        .map(toUse),
      recent: history.entries
        .filter(({ sortDate }) => sortDate <= now)
        .slice(0, LISTED_PLANS)
        .map(toUse),
      arrangements: normalizeArrangements(response).flatMap((arrangement) => {
        if (arrangement.archived) {
          return [];
        }
        const details = {
          ...toFoundArrangement(arrangement),
          lengthSeconds: arrangement.length,
          sequence: arrangement.sequence,
        };
        const lyrics = includeLyrics
          ? lyricsOf(byId.get(arrangement.id))
          : null;
        return [lyrics === null ? details : { ...details, lyrics }];
      }),
    };
  });

export const getSongDetailsForAssistant = (
  input: { readonly songIds: readonly string[]; readonly lyrics: boolean },
  now: Date,
  dependencies: SongDetailsDependencies
): Effect.Effect<readonly DetailedSong[], PlanningCenterError> =>
  Effect.forEach(
    [...new Set(input.songIds)].slice(0, MAX_DETAILED_SONGS),
    (songId) => readSong(songId, input.lyrics, now, dependencies),
    { concurrency: SONG_CONCURRENCY }
  );
