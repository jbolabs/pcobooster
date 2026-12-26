import { serviceTypeAbilities } from "@pcobooster/planning-center-models/access";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  needsSongs,
  songsDoneBy,
  songsSung,
} from "@pcobooster/planning-center-models/songs-done";
import type { SongDone } from "@pcobooster/planning-center-models/songs-done";
import { useState } from "react";
import { useWindowDimensions } from "react-native";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { planReads } from "../plan/reads";
import type { PlanIds } from "../plan/reads";
import { useSongHistories } from "../plan/runsheet/use-song-histories";
import { usePastSongs } from "../plan/use-past-songs";
import { usePeoplePastPlans } from "../plan/use-people-past-plans";

/** As many people as one request reads. */
const READ_AT_ONCE = 16;
/** The shortest a row gets, so everyone on the first screen is read. */
const ROW_HEIGHT = 60;

/** The songs someone did in the past year, "unread" until that is known, or null when it can't be. */
export type SongsDone = readonly SongDone[] | "unread" | null;

/**
 * What the people who could take a coming plan's seat have done of its songs. Always null where
 * songs don't matter: on sound or coffee, on a past plan, and for people who can't schedule.
 */
export const useSongsDone = (
  {
    ids,
    date,
    teamName,
    positionName,
  }: {
    ids: PlanIds;
    date: Date;
    teamName: string;
    positionName: string;
  },
  /** In the order they are listed. */
  personIds: readonly string[]
) => {
  const context = useProductClient();
  const timeZone = useOrgTimeZone();
  const now = useClock().now();
  const { data: access } = useVisibleQuery(planReads.access(context));
  const applies =
    access !== undefined &&
    serviceTypeAbilities(access, ids.serviceTypeId).scheduleLedTeams &&
    date > now &&
    needsSongs(positionName, teamName);
  const { height } = useWindowDimensions();
  const [readTo, setReadTo] = useState(
    Math.ceil(height / ROW_HEIGHT / READ_AT_ONCE) * READ_AT_ONCE
  );
  const itemsQuery = useVisibleQuery({
    ...planReads.items(context, ids),
    enabled: applies && personIds.length > 0,
  });
  const items = (applies ? itemsQuery.data : undefined) ?? [];
  const songIds = new Set(
    items.flatMap(({ song }) => (song === null ? [] : [song.id]))
  );
  const histories = useSongHistories([...songIds]);
  const songs = songsSung(
    items,
    histories,
    formatCalendarDayInTimeZone(now, timeZone),
    timeZone
  );
  const { plans, isSettled } = usePeoplePastPlans(
    songs === null ? [] : personIds.slice(0, readTo)
  );
  const { result: doneByPerson, isSettled: areOrdersSettled } = usePastSongs(
    histories.values(),
    (orderOf) =>
      new Map(
        [...plans].map(([personId, seats]) => [
          personId,
          songs === null ? null : songsDoneBy(songs, seats, orderOf),
        ])
      )
  );
  const isReadingSongs =
    itemsQuery.isPending ||
    [...songIds].some((songId) => !histories.has(songId));
  return {
    of: (personId: string): SongsDone => {
      if (!applies || (songs === null && !isReadingSongs)) {
        return null;
      }
      const done = doneByPerson.get(personId);
      if (songs !== null && done !== undefined) {
        return done ?? (areOrdersSettled ? null : "unread");
      }
      return isSettled && songs !== null && personIds.indexOf(personId) < readTo
        ? null
        : "unread";
    },
    /** Reads on once this part of the list, from 0 to 1, has been on screen. */
    readThrough: (part: number) => {
      const pages = Math.ceil((personIds.length * part) / READ_AT_ONCE);
      setReadTo((current) => Math.max(current, pages * READ_AT_ONCE));
    },
  };
};
