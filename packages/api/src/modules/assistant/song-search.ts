/**
 * Song search for an AI assistant. The assistant brings the meaning ("songs about surrender for a
 * quiet moment") as several words and titles to look for; this reads the church's own library as
 * Planning Center has it now and answers which songs fit. Nothing about a church's songs is
 * stored beyond the song catalog's short-lived cache.
 *
 * What each part costs in Planning Center requests:
 * - Title, author, themes, notes, and when a song was last scheduled are on the song itself: one
 *   request per 100 songs, shared with the app's own search and cached for an hour.
 * - Tempo and keys are on a song's arrangements: one request per song. A search that needs them
 *   reads `ARRANGEMENT_READS` candidates, best match first, and says where to continue.
 */
import { normalizeArrangements } from "@pcobooster/api/modules/planning-center/get-song-options";
import { normalizeSongCatalogEntry } from "@pcobooster/api/modules/planning-center/plan-items-shared";
import { isCatalogTruncated } from "@pcobooster/api/modules/planning-center/song-library";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterSongsService } from "@pcobooster/api/planning-center/services/songs-service";
import {
  formatCalendarDayInTimeZone,
  orgCalendarDaysBetween,
} from "@pcobooster/planning-center-models/calendar";
import { isString } from "@pcobooster/planning-center-models/json";
import {
  parseMusicalKey,
  semitonesUp,
} from "@pcobooster/planning-center-models/key-theory";
import type { MusicalKey } from "@pcobooster/planning-center-models/key-theory";
import { rateKeyChange } from "@pcobooster/planning-center-models/key-transition-advice";
import { scoreSongSearch } from "@pcobooster/planning-center-models/song-search";
import type {
  ArrangementOption,
  PCResource,
} from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

/** Songs one search reads arrangements for, which leaves room to load the catalog too. */
export const ARRANGEMENT_READS = 20;
const ARRANGEMENT_CONCURRENCY = 5;

export type SongSort = "match" | "rested" | "recent" | "title";

export interface AssistantSongSearch {
  /** A song matches when any one of these does; none matches every song. */
  readonly words: readonly string[];
  readonly notScheduledForDays: number | null;
  readonly scheduledWithinDays: number | null;
  readonly key: MusicalKey | null;
  /** Only songs with a key that follows this one smoothly. */
  readonly afterKey: MusicalKey | null;
  readonly minBpm: number | null;
  readonly maxBpm: number | null;
  readonly sort: SongSort;
  readonly limit: number;
  readonly offset: number;
}

export interface FoundSong {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly themes: string;
  /** Which of the search's words matched. */
  readonly matched: readonly string[];
  /** The congregation's calendar day, YYYY-MM-DD; null when never scheduled. */
  readonly lastScheduled: string | null;
  /** Negative when it is already on an upcoming plan. */
  readonly daysSinceScheduled: number | null;
  readonly arrangements?: readonly FoundArrangement[];
  /** The key that follows `afterKey`, and why it fits. */
  readonly fit?: { readonly key: string; readonly why: string };
}

export interface FoundArrangement {
  readonly name: string;
  readonly bpm: number | null;
  readonly meter: string | null;
  readonly keys: readonly string[];
}

export interface AssistantSongResults {
  readonly songs: readonly FoundSong[];
  /** Songs that fit the words and dates, before key and tempo. */
  readonly matches: number;
  readonly librarySize: number;
  /** Where the next search continues; null when this one reached the end. */
  readonly nextOffset: number | null;
  /** The library is larger than one read covers, so songs late in the alphabet are missing. */
  readonly libraryTruncated: boolean;
}

export interface AssistantSongSearchDependencies {
  readonly cacheScope: string;
  readonly timeZone: string;
  readonly now: Date;
  readonly songs: Pick<
    PlanningCenterSongsService,
    "getSongsCatalogCached" | "getSongArrangementsWithKeys"
  >;
}

interface Candidate {
  readonly song: FoundSong;
  readonly score: number;
}

const toCandidate = (
  resource: PCResource,
  { words }: AssistantSongSearch,
  { now, timeZone }: AssistantSongSearchDependencies
): Candidate | null => {
  const entry = normalizeSongCatalogEntry(resource);
  if (entry.hidden) {
    return null;
  }
  const { notes } = resource.attributes;
  const searchable = {
    ...entry,
    themes: `${entry.themes} ${isString(notes) ? notes : ""}`,
  };
  const matched: string[] = [];
  let score = 0;
  for (const word of words) {
    const wordScore = scoreSongSearch(searchable, word, now);
    if (wordScore > 0) {
      matched.push(word);
      score += wordScore;
    }
  }
  if (words.length > 0 && matched.length === 0) {
    return null;
  }
  const { lastScheduledAt } = entry;
  return {
    score,
    song: {
      id: entry.id,
      title: entry.title,
      author: entry.author,
      themes: entry.themes,
      matched,
      lastScheduled:
        lastScheduledAt === null
          ? null
          : formatCalendarDayInTimeZone(lastScheduledAt, timeZone),
      daysSinceScheduled:
        lastScheduledAt === null
          ? null
          : orgCalendarDaysBetween(lastScheduledAt, now, timeZone),
    },
  };
};

const fitsDates = (
  { daysSinceScheduled }: FoundSong,
  { notScheduledForDays, scheduledWithinDays }: AssistantSongSearch
): boolean => {
  const rested =
    notScheduledForDays === null ||
    daysSinceScheduled === null ||
    daysSinceScheduled >= notScheduledForDays;
  const recent =
    scheduledWithinDays === null ||
    (daysSinceScheduled !== null && daysSinceScheduled <= scheduledWithinDays);
  return rested && recent;
};

const byTitle = (a: Candidate, b: Candidate): number =>
  a.song.title.localeCompare(b.song.title);

/** Songs never scheduled come last whichever way the dates run. */
const byDaysSince =
  (direction: 1 | -1) =>
  (a: Candidate, b: Candidate): number => {
    const left = a.song.daysSinceScheduled;
    const right = b.song.daysSinceScheduled;
    if (left === null || right === null) {
      return Number(left === null) - Number(right === null) || byTitle(a, b);
    }
    return (left - right) * direction || byTitle(a, b);
  };

const comparators = {
  match: (a, b) => b.score - a.score || byTitle(a, b),
  rested: byDaysSince(-1),
  recent: byDaysSince(1),
  title: byTitle,
} as const satisfies Record<SongSort, (a: Candidate, b: Candidate) => number>;

export const toFoundArrangement = (
  arrangement: ArrangementOption
): FoundArrangement => ({
  name: arrangement.name,
  bpm: arrangement.bpm,
  meter: arrangement.meter,
  keys: [
    ...new Set(
      arrangement.keys.flatMap(({ startingKey }) =>
        startingKey === null ? [] : [startingKey]
      )
    ),
  ],
});

const isSameKey = (a: MusicalKey, b: MusicalKey): boolean =>
  a.minor === b.minor && semitonesUp(a, b) === 0;

const isInTempo = (
  bpm: number | null,
  { minBpm, maxBpm }: AssistantSongSearch
): boolean =>
  (minBpm === null && maxBpm === null) ||
  (bpm !== null && bpm >= (minBpm ?? 0) && bpm <= (maxBpm ?? Infinity));

/**
 * The song with the arrangements that fit the key and tempo, or null when none does. Every
 * condition has to hold for the same arrangement.
 */
const withFittingArrangements = (
  song: FoundSong,
  arrangements: readonly ArrangementOption[],
  search: AssistantSongSearch
): FoundSong | null => {
  let fit: FoundSong["fit"];
  const fitting = arrangements.filter((arrangement) => {
    if (arrangement.archived || !isInTempo(arrangement.bpm, search)) {
      return false;
    }
    const keys = toFoundArrangement(arrangement).keys.flatMap((name) => {
      const key = parseMusicalKey(name);
      return key === null ? [] : [{ name, key }];
    });
    const inKey = keys.filter(
      ({ key }) => search.key === null || isSameKey(key, search.key)
    );
    if (search.key !== null && inKey.length === 0) {
      return false;
    }
    const { afterKey } = search;
    if (afterKey === null) {
      return true;
    }
    const smooth = inKey.find(
      ({ key }) => rateKeyChange(afterKey, key).level === "smooth"
    );
    if (smooth === undefined) {
      return false;
    }
    fit ??= {
      key: smooth.name,
      why: rateKeyChange(afterKey, smooth.key).reason,
    };
    return true;
  });
  if (fitting.length === 0) {
    return null;
  }
  const found = { ...song, arrangements: fitting.map(toFoundArrangement) };
  return fit === undefined ? found : { ...found, fit };
};

const needsArrangements = (search: AssistantSongSearch): boolean =>
  search.key !== null ||
  search.afterKey !== null ||
  search.minBpm !== null ||
  search.maxBpm !== null;

export const searchSongsForAssistant = (
  search: AssistantSongSearch,
  dependencies: AssistantSongSearchDependencies
): Effect.Effect<AssistantSongResults, PlanningCenterError> =>
  Effect.gen(function* findSongs() {
    const catalog = yield* dependencies.songs.getSongsCatalogCached(
      dependencies.cacheScope
    );
    const candidates = catalog
      .flatMap((resource) => {
        const candidate = toCandidate(resource, search, dependencies);
        return candidate !== null && fitsDates(candidate.song, search)
          ? [candidate]
          : [];
      })
      .toSorted(comparators[search.sort]);
    const summary = {
      matches: candidates.length,
      librarySize: catalog.length,
      libraryTruncated: isCatalogTruncated(catalog),
    };
    const nextOffset = (read: number): number | null =>
      search.offset + read < candidates.length ? search.offset + read : null;

    if (!needsArrangements(search)) {
      const page = candidates.slice(
        search.offset,
        search.offset + search.limit
      );
      return {
        songs: page.map(({ song }) => song),
        ...summary,
        nextOffset: nextOffset(page.length),
      };
    }

    const read = candidates.slice(
      search.offset,
      search.offset + ARRANGEMENT_READS
    );
    const checked = yield* Effect.forEach(
      read,
      ({ song }) =>
        Effect.map(
          dependencies.songs.getSongArrangementsWithKeys(song.id),
          (response) =>
            withFittingArrangements(
              song,
              normalizeArrangements(response),
              search
            )
        ),
      { concurrency: ARRANGEMENT_CONCURRENCY }
    );
    const songs: FoundSong[] = [];
    let used = 0;
    for (const song of checked) {
      if (songs.length === search.limit) {
        break;
      }
      used += 1;
      if (song !== null) {
        songs.push(song);
      }
    }
    return { songs, ...summary, nextOffset: nextOffset(used) };
  });
