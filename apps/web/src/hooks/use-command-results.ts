import type { PeopleDashboardRosterPerson } from "@pcobooster/contracts/http/people-schemas";
import type { SongLibraryEntry } from "@pcobooster/contracts/http/songs";
import {
  buildServicePlanRows,
  orderPlansFromToday,
} from "@pcobooster/planning-center-models/service-plans";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type { Plan } from "@pcobooster/planning-center-models/types";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useMemo } from "react";

import { useBrowserStorage } from "@/hooks/use-browser-storage";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { peopleDashboardRosterQueryOptions } from "@/hooks/use-people-dashboard";
import { usePeopleSearch } from "@/hooks/use-people-search";
import { useSectionAccess } from "@/hooks/use-planning-center-access";
import { createPlansQueryOptions } from "@/hooks/use-plans";
import { useServiceTypes } from "@/hooks/use-service-types";
import { useSettledValue } from "@/hooks/use-settled-value";
import { songLibraryQueryOptions } from "@/hooks/use-song-library";
import {
  planSearchText,
  rankCommands,
  scoreCommand,
} from "@/lib/command-search";
import type { RankedCommand } from "@/lib/command-search";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import type { LoadFailure } from "@/lib/load-failure";
import { readCachedPeopleDashboardRoster } from "@/lib/people-dashboard-cache";
import {
  hydrateQueryFromCache,
  useHydrateQueryFromCache,
} from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import {
  RECENT_PEOPLE_STORAGE_KEY,
  parseRecentPeople,
} from "@/lib/recent-people";
import { RECENT_SONGS_STORAGE_KEY, parseRecentSongs } from "@/lib/recent-songs";
import { readCachedPlansEntry } from "@/lib/schedule-catalog-cache";
import { readSavedSongLibrary } from "@/lib/song-library-cache";
import { selectSongLibrary } from "@/lib/songs-index";

/**
 * Finding something to open doesn't need its latest details, so the palette reuses lists the
 * browser already has for this long before spending Planning Center requests on them.
 */
const PALETTE_STALE_TIME_MS = 60 * 60 * 1000;
const RESULTS_PER_GROUP = 5;
const BROWSED_PLANS = 4;
const BROWSED_SONGS = 3;
const BROWSED_PEOPLE = 3;
/** People outside every team need a live search; it waits for a pause in typing. */
const PEOPLE_SEARCH_SETTLE_MS = 250;
/** "dec 27" is a date, never a name worth a live search. */
const HAS_DIGIT = /\d/u;

export interface PersonResult {
  readonly id: string;
  readonly name: string;
  /** The teams they are on; empty for someone found outside them. */
  readonly teams: string;
}

export interface SongResult {
  readonly id: string;
  readonly title: string;
  readonly author: string;
}

export interface CommandResults<Item> {
  readonly results: readonly RankedCommand<Item>[];
  readonly loading: boolean;
  /** Why matches may be missing; null once every list has loaded. */
  readonly failure: LoadFailure | null;
}

/** Every plan already in this tab, from the agenda's windows and the upcoming lists. */
const plansInCache = (
  queryClient: QueryClient,
  serviceTypeId: string
): Plan[] => {
  const byId = new Map<string, Plan>();
  for (const [, plans] of queryClient.getQueriesData<Plan[]>({
    queryKey: queryKeys.plans(serviceTypeId),
  })) {
    for (const plan of plans ?? []) {
      byId.set(plan.id, plan);
    }
  }
  return [...byId.values()];
};

/**
 * Plans by service, title, series, or date. With nothing typed, the next few plans this browser
 * already knows; typing loads the upcoming lists it doesn't have.
 */
export const usePlanResults = (
  query: string,
  now: Date
): CommandResults<ServicePlanRow> & {
  /** Every plan from today on, soonest first. */
  readonly upcoming: readonly ServicePlanRow[];
} => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const serviceTypesQuery = useServiceTypes();
  const { data: serviceTypes } = serviceTypesQuery;
  const searching = query !== "";
  const lists = useQueries({
    queries: (serviceTypes ?? []).map((serviceType) => {
      const options = createPlansQueryOptions(serviceType.id);
      hydrateQueryFromCache(queryClient, options.queryKey, () =>
        readCachedPlansEntry(serviceType.id)
      );
      return {
        ...options,
        staleTime: PALETTE_STALE_TIME_MS,
        enabled: searching,
      };
    }),
  });
  const { upcoming, past } = orderPlansFromToday(
    buildServicePlanRows(
      serviceTypes ?? [],
      (serviceType) => plansInCache(queryClient, serviceType.id),
      new Set(serviceTypes?.map((serviceType) => serviceType.id))
    ),
    orgTimeZone,
    now
  );
  return {
    upcoming,
    results: searching
      ? rankCommands(
          [...upcoming, ...past],
          (row) => planSearchText(row, orgTimeZone, now),
          query,
          RESULTS_PER_GROUP
        )
      : upcoming.slice(0, BROWSED_PLANS).map((item) => ({ item, score: 0 })),
    loading: isWaiting(serviceTypesQuery) || lists.some(isWaiting),
    failure: loadFailureOf([serviceTypesQuery, ...lists]),
  };
};

const toSongResult = (song: SongLibraryEntry): SongResult => ({
  id: song.id,
  title: song.title || "Untitled song",
  author: song.author,
});

/** Songs from the library, ranked as the Songs page ranks them; recently opened ones to browse. */
export const useSongResults = (
  query: string,
  now: Date
): CommandResults<SongResult> => {
  const { songs: enabled } = useSectionAccess();
  const [storedRecent] = useBrowserStorage(RECENT_SONGS_STORAGE_KEY);
  const { songId: openSongId } = useParams({ strict: false });
  const searching = query !== "";
  useHydrateQueryFromCache(
    songLibraryQueryOptions.queryKey,
    readSavedSongLibrary
  );
  const songsQuery = useQuery({
    ...songLibraryQueryOptions,
    staleTime: PALETTE_STALE_TIME_MS,
    enabled: enabled && searching,
  });
  const { data } = songsQuery;
  const results = useMemo(() => {
    if (!enabled) {
      return [];
    }
    const recent = parseRecentSongs(storedRecent);
    if (!searching) {
      return recent
        .filter(({ id }) => id !== openSongId)
        .slice(0, BROWSED_SONGS)
        .map((item) => ({ item, score: 0 }));
    }
    const library = selectSongLibrary(
      data?.songs ?? [],
      { filter: "all", sort: "recent", query },
      now
    )
      .slice(0, RESULTS_PER_GROUP)
      .map(toSongResult);
    // A song added in the last hour isn't in the saved library yet.
    const known = new Set(data?.songs.map((song) => song.id));
    const added = recent.filter((song) => !known.has(song.id));
    const textOf = (song: SongResult) => ({
      label: song.title,
      keywords: song.author,
    });
    return [
      ...rankCommands(added, textOf, query, RESULTS_PER_GROUP),
      ...library.map((item) => ({
        item,
        // The library also matches themes and parts of words.
        score: Math.max(1, scoreCommand(textOf(item), query)),
      })),
    ].slice(0, RESULTS_PER_GROUP);
  }, [data, enabled, now, openSongId, query, searching, storedRecent]);
  return {
    results,
    loading: isWaiting(songsQuery),
    failure: loadFailureOf([songsQuery]),
  };
};

const toPersonResult = (person: PeopleDashboardRosterPerson): PersonResult => ({
  id: person.id,
  name: person.name,
  teams: person.teams.join(", "),
});

/**
 * People opened recently, named from the roster this browser already has, so browsing them
 * costs no Planning Center request.
 */
const useRecentPeople = (
  roster: readonly PeopleDashboardRosterPerson[]
): readonly RankedCommand<PersonResult>[] => {
  const [stored] = useBrowserStorage(RECENT_PEOPLE_STORAGE_KEY);
  const { personId: openPersonId } = useParams({ strict: false });
  const byId = new Map(roster.map((person) => [person.id, person]));
  return parseRecentPeople(stored)
    .flatMap((id) => {
      const person = id === openPersonId ? undefined : byId.get(id);
      return person === undefined
        ? []
        : [{ item: toPersonResult(person), score: 0 }];
    })
    .slice(0, BROWSED_PEOPLE);
};

/**
 * People from the teams roster at once, then from a Planning Center search when the roster has
 * few matches, since people outside every team are only there. Recently opened ones to browse.
 */
export const usePersonResults = (
  query: string
): CommandResults<PersonResult> => {
  const { people: enabled } = useSectionAccess();
  const searching = enabled && query !== "";
  useHydrateQueryFromCache(
    peopleDashboardRosterQueryOptions.queryKey,
    readCachedPeopleDashboardRoster
  );
  const roster = useQuery({
    ...peopleDashboardRosterQueryOptions,
    staleTime: PALETTE_STALE_TIME_MS,
    enabled: searching,
  });
  const people = roster.data?.people ?? [];
  const recent = useRecentPeople(enabled ? people : []);
  const onTeams = searching
    ? rankCommands(
        people.map(toPersonResult),
        (person) => ({ label: person.name, keywords: person.teams }),
        query,
        RESULTS_PER_GROUP
      )
    : [];
  const wantsSearch =
    searching &&
    !HAS_DIGIT.test(query) &&
    !isWaiting(roster) &&
    onTeams.length < RESULTS_PER_GROUP;
  const settledQuery = useSettledValue(query, PEOPLE_SEARCH_SETTLE_MS);
  const search = usePeopleSearch(wantsSearch ? settledQuery : "");
  const listed = new Set(onTeams.map(({ item }) => item.id));
  const others =
    wantsSearch && settledQuery === query && !search.isPlaceholderData
      ? (search.data ?? []).flatMap((person) =>
          listed.has(person.id)
            ? []
            : [
                {
                  item: { id: person.id, name: person.fullName, teams: "" },
                  score: Math.max(
                    1,
                    scoreCommand({ label: person.fullName }, query)
                  ),
                },
              ]
        )
      : [];
  return {
    results: searching
      ? [...onTeams, ...others].slice(0, RESULTS_PER_GROUP)
      : recent,
    loading:
      searching &&
      (isWaiting(roster) ||
        (wantsSearch &&
          (settledQuery !== query || search.isFetching || isWaiting(search)))),
    failure: loadFailureOf([roster, search]),
  };
};
