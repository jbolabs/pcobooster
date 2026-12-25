import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  needsSongs,
  songsDoneBy,
  songsSung,
} from "@pcobooster/planning-center-models/songs-done";
import type { SongDone } from "@pcobooster/planning-center-models/songs-done";
import { useState } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePastSongs } from "@/hooks/use-past-songs";
import { usePeoplePastPlans } from "@/hooks/use-people-past-plans";
import { usePlanItems } from "@/hooks/use-plan-items";
import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
import { useSongHistories } from "@/hooks/use-song-histories";
import { currentDate } from "@/lib/clock";
import { isUpcoming } from "@/lib/schedule/upcoming";

/** As many people as one request reads. */
const READ_AT_ONCE = 16;
const NOBODY: ReadonlySet<string> = new Set();

export interface SongsDone {
  /** Which of the plan's songs they did in the past year; null until that is known in full. */
  readonly of: (personId: string) => readonly SongDone[] | null;
  /** Reads the past of someone who came on screen, with the ones listed after them. */
  readonly want: (personId: string) => void;
}

/**
 * What the people who could take a coming plan's seat have done of its songs. Null where songs
 * don't matter: on sound or coffee, on a past plan, and for people who can't schedule.
 */
export const useSongsDone = (
  seat: {
    readonly serviceTypeId: string | null;
    readonly planId: string | null;
    readonly planDate: Date | null;
    readonly teamName: string;
    readonly positionName: string;
  },
  /** In the order they are listed. */
  personIds: readonly string[]
): SongsDone | null => {
  const { serviceTypeId, planId, planDate, teamName, positionName } = seat;
  const timeZone = useOrganizationTimeZone();
  const abilities = useServiceTypeAbilities(serviceTypeId);
  const applies =
    abilities?.scheduleLedTeams === true &&
    planDate !== null &&
    isUpcoming(planDate.toISOString()) &&
    needsSongs(positionName, teamName);
  const [wantedIds, setWantedIds] = useState(NOBODY);
  // Nothing is read until someone in the list is on screen.
  const reads = applies && personIds.some((id) => wantedIds.has(id));
  const { data: items = [] } = usePlanItems(
    reads ? serviceTypeId : null,
    reads ? planId : null
  );
  const histories = useSongHistories(
    items.flatMap(({ song }) => (song === null ? [] : [song.id]))
  );
  const songs = songsSung(
    items,
    histories,
    formatCalendarDayInTimeZone(currentDate(), timeZone),
    timeZone
  );
  const { plans } = usePeoplePastPlans(
    personIds.filter((id) => wantedIds.has(id)),
    { enabled: reads && songs !== null }
  );
  const { result: doneByPerson } = usePastSongs(
    histories.values(),
    (orderOf) =>
      new Map(
        [...plans].map(([personId, seats]) => [
          personId,
          songs === null ? null : songsDoneBy(songs, seats, orderOf),
        ])
      )
  );
  if (!applies) {
    return null;
  }
  return {
    of: (personId) => doneByPerson.get(personId) ?? null,
    want: (personId) => {
      const start = personIds.indexOf(personId);
      setWantedIds((current) =>
        current.has(personId) || start === -1
          ? current
          : new Set([
              ...current,
              ...personIds.slice(start, start + READ_AT_ONCE),
            ])
      );
    },
  };
};
