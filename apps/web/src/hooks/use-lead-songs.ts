import {
  compareLeaders,
  ledSongsOf,
  songsToLead,
} from "@pcobooster/planning-center-models/plan-leaders";
import type { LedSong } from "@pcobooster/planning-center-models/plan-leaders";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { useQueries } from "@tanstack/react-query";

import { usePastSongs } from "@/hooks/use-past-songs";
import { usePeoplePastPlans } from "@/hooks/use-people-past-plans";
import { usePlanItems } from "@/hooks/use-plan-items";
import { createSongHistoryQueryOptions } from "@/hooks/use-song-history";
import { createSongOptionsQueryOptions } from "@/hooks/use-song-options";
import { currentDate } from "@/lib/clock";
import { loadFailureOf } from "@/lib/load-failure";
import type { LoadFailure } from "@/lib/load-failure";

export interface LeaderChoice {
  readonly person: PersonWithAvailability;
  /** Empty until everything about the songs is known, or when the plan has none. */
  readonly songs: readonly LedSong[];
  /** How many different songs they led, of `songCount`. */
  readonly led: number;
}

export interface LeadSongs {
  /** The ones who led the most first, once that is known. */
  readonly choices: readonly LeaderChoice[];
  readonly songCount: number;
  readonly status: "loading" | "ready" | "failed";
  readonly failure: LoadFailure | null;
}

const songIdsIn = (songs: readonly LedSong[]): Set<string> =>
  new Set(songs.flatMap(({ item }) => (item.song ? [item.song.id] : [])));

/** What each person led of the plan's songs, and the keys that would change for them. */
export const useLeadSongs = ({
  serviceTypeId,
  planId,
  position,
  people,
  candidates,
}: {
  serviceTypeId: string;
  planId: string;
  position: { readonly name: string; readonly teamName: string };
  /** The ones to compare; undefined until they load. */
  people: readonly PersonWithAvailability[] | undefined;
  /** Everyone on the position's roster. */
  candidates: readonly PersonWithAvailability[];
}): LeadSongs => {
  const itemsQuery = usePlanItems(serviceTypeId, planId);
  const songs = songsToLead(itemsQuery.data ?? []);
  const songIds = [...new Set(songs.map(({ songId }) => songId))].toSorted();
  const histories = useQueries({
    queries: songIds.map((songId) => createSongHistoryQueryOptions(songId)),
  });
  const options = useQueries({
    queries: songIds.map((songId) => ({
      ...createSongOptionsQueryOptions(songId, serviceTypeId),
      placeholderData: undefined,
    })),
  });
  const compares = songIds.length > 0;
  const past = usePeoplePastPlans(
    (people ?? []).map(({ id }) => id),
    { enabled: compares, waitedOn: true }
  );
  const reads = [itemsQuery, ...histories, ...options];
  const isRead =
    people !== undefined &&
    reads.every(({ data }) => data !== undefined) &&
    (!compares || people.every(({ id }) => past.plans.has(id)));
  const plays = new Map(
    songIds.map((songId, index) => [
      songId,
      histories[index]?.data?.entries ?? [],
    ])
  );
  const optionsById = new Map(
    songIds.flatMap((songId, index) => {
      const set = options[index]?.data;
      return set === undefined || set === null ? [] : [[songId, set] as const];
    })
  );
  const now = currentDate();
  const { result: ledByPerson, failure: ordersFailure } = usePastSongs(
    histories.flatMap(({ data }) => data ?? []),
    (orderOf) =>
      (isRead ? people : []).map((person) => {
        const ledSongs = ledSongsOf({
          songs,
          person,
          candidates,
          position,
          pastPositions: past.plans.get(person.id) ?? [],
          plays,
          options: optionsById,
          // A plan that can't be opened still says who was on it, and that it listed the song.
          orderOf: (id) =>
            orderOf(id) === null
              ? songs.map(({ songId }) => ({ songId, half: null }))
              : orderOf(id),
          now,
        });
        return ledSongs === null
          ? null
          : {
              person,
              songs: ledSongs,
              led: songIdsIn(ledSongs.filter(({ led }) => led)).size,
            };
      }),
    { waitedOn: true }
  );
  const failure = loadFailureOf(reads) ?? past.failure ?? ordersFailure;
  const choices = ledByPerson.filter((choice) => choice !== null);
  if (!isRead || choices.length < people.length) {
    return {
      choices: (people ?? []).map((person) => ({ person, songs: [], led: 0 })),
      songCount: songIds.length,
      status: failure === null ? "loading" : "failed",
      failure,
    };
  }
  return {
    choices: compares
      ? choices.toSorted((a, b) =>
          compareLeaders(
            { led: a.led, tiredness: a.person.tiredness },
            { led: b.led, tiredness: b.person.tiredness }
          )
        )
      : choices,
    songCount: songIds.length,
    status: "ready",
    failure: null,
  };
};
