import { orgCalendarDaysBetween } from "@pcobooster/planning-center-models/calendar";
import {
  keysStartTicked,
  isSongLeaderPosition,
  ledSongsOf,
  mayLeadSongs,
  songsToLead,
} from "@pcobooster/planning-center-models/plan-leaders";
import type { LedSong } from "@pcobooster/planning-center-models/plan-leaders";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import { servicePartsOf } from "@pcobooster/planning-center-models/service-parts";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { useState } from "react";

import { useProductClient } from "../../app-shell/queries";
import {
  useVisibleQueries,
  useVisibleQuery,
} from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { useContentAccess } from "../plan/content-access";
import { planReads } from "../plan/reads";
import type { PlanIds } from "../plan/reads";
import { songReads } from "../plan/runsheet/reads";
import { useSongHistories } from "../plan/runsheet/use-song-histories";
import { usePastSongs } from "../plan/use-past-songs";
import { usePeoplePastPlans } from "../plan/use-people-past-plans";
import type { LeaderKeyChange } from "../plan/writes";
import type { ResolvedSlot } from "./presentation";

export interface LedSongs {
  readonly songs: readonly LedSong[];
  /** How many different songs they led, of `songCount`. */
  readonly led: number;
  readonly songCount: number;
  /** Which service an item is for, when the order holds several. */
  readonly serviceOf: ReadonlyMap<string, string>;
  /** Whether the reader may change the plan's keys. */
  readonly canChangeKeys: boolean;
  readonly isTicked: (itemId: string) => boolean;
  readonly turn: (itemId: string) => void;
  /** The keys to change with adding them. */
  readonly changes: readonly LeaderKeyChange[];
}

/**
 * What someone led of a coming plan's songs, and the keys that would change for them. Null until
 * it is all known, and for a position that doesn't lead or sing.
 */
export const useLedSongs = ({
  ids,
  slot,
  date,
  person,
  candidates,
}: {
  ids: PlanIds;
  slot: ResolvedSlot | undefined;
  date: Date;
  /** Undefined while nobody is looked at, so nothing is read. */
  person: PersonWithAvailability | undefined;
  /** Everyone on the position's roster. */
  candidates: readonly PersonWithAvailability[];
}): LedSongs | null => {
  const context = useProductClient();
  const timeZone = useOrgTimeZone();
  const now = useClock().now();
  const { canEdit: canChangeKeys } = useContentAccess(ids.serviceTypeId);
  /** The person's songs whose tick was turned from how it started. */
  const [turned, setTurned] = useState<ReadonlySet<string>>(new Set());
  const applies =
    person !== undefined &&
    slot !== undefined &&
    date > now &&
    mayLeadSongs(slot.position.name, slot.group.teamName);
  const { data: items } = useVisibleQuery({
    ...planReads.items(context, ids),
    enabled: applies,
  });
  const { data: times } = useVisibleQuery({
    ...planReads.times(context, ids),
    enabled: applies,
  });
  const songs = applies ? songsToLead(items ?? []) : [];
  const songIds = [...new Set(songs.map(({ songId }) => songId))];
  const histories = useSongHistories(songIds);
  const options = useVisibleQueries({
    queries: songIds.map((songId) =>
      songReads.options(context, ids.serviceTypeId, songId)
    ),
  });
  const { plans } = usePeoplePastPlans(
    applies && songs.length > 0 ? [person.id] : []
  );
  const pastPositions = person === undefined ? undefined : plans.get(person.id);
  const isRead =
    songIds.every((songId) => histories.has(songId)) &&
    options.every(({ data }) => data !== undefined);
  const { result: ledSongs } = usePastSongs(histories.values(), (orderOf) =>
    !applies || !isRead || songs.length === 0 || pastPositions === undefined
      ? null
      : ledSongsOf({
          songs,
          person,
          candidates,
          position: { name: slot.position.name, teamName: slot.group.teamName },
          pastPositions,
          plays: new Map(
            songIds.map((songId) => [
              songId,
              histories.get(songId)?.entries ?? [],
            ])
          ),
          options: new Map(
            songIds.flatMap((songId, index) => {
              const set = options[index]?.data;
              return set === undefined || set === null
                ? []
                : [[songId, set] as const];
            })
          ),
          // A plan that can't be opened still says who was on it, and that it listed the song.
          orderOf: (planId) => {
            const order = orderOf(planId);
            return order === null
              ? songIds.map((songId) => ({ songId, half: null }))
              : order;
          },
          now,
        })
  );
  if (!applies || ledSongs === null || times === undefined) {
    return null;
  }
  const parts = servicePartsOf(items ?? [], times) ?? [];
  // A backing vocal's keys are only offered: the song keeps its leader's key.
  const startTicked =
    isSongLeaderPosition(slot.position.name) &&
    keysStartTicked({
      daysAhead: orgCalendarDaysBetween(now, date, timeZone),
      serviceCount: Math.max(parts.length, 1),
    });
  const tickKey = (itemId: string) =>
    [slot.position.id, person.id, itemId].join(":");
  const isTicked = (itemId: string) =>
    startTicked !== turned.has(tickKey(itemId));
  return {
    songs: ledSongs,
    led: new Set(
      ledSongs.flatMap(({ led, item }) =>
        led && item.song !== null ? [item.song.id] : []
      )
    ).size,
    songCount: songIds.length,
    serviceOf: new Map(
      parts.flatMap(({ time, items: own }) =>
        own.map(
          ({ id }) => [id, formatTimeOfDay(time.startsAt, timeZone)] as const
        )
      )
    ),
    canChangeKeys,
    isTicked,
    turn: (itemId) => {
      setTurned((current) => {
        const next = new Set(current);
        if (!next.delete(tickKey(itemId))) {
          next.add(tickKey(itemId));
        }
        return next;
      });
    },
    changes: canChangeKeys
      ? ledSongs.flatMap(({ item, change }): LeaderKeyChange[] =>
          change !== null && isTicked(item.id) ? [{ item, change }] : []
        )
      : [],
  };
};
