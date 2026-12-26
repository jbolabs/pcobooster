import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import { ownSongNote } from "@pcobooster/planning-center-models/songs-to-learn";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

import { useMyPastYear } from "@/hooks/use-my-past-year";
import { useMyScheduledServices } from "@/hooks/use-my-scheduled-services";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSongHistories } from "@/hooks/use-song-histories";
import { currentDate } from "@/lib/clock";

const NONE: ReadonlyMap<string, string> = new Map();

/**
 * What a coming plan's songs are to the reader, by item: their first time in a year, or last done
 * in another key. Empty until their own past and every song's history have been read.
 */
export const useOwnSongNotes = (
  items: readonly PlanItem[],
  wanted: boolean
): ReadonlyMap<string, string> => {
  const timeZone = useOrganizationTimeZone();
  const histories = useSongHistories(
    wanted ? items.flatMap(({ song }) => (song === null ? [] : [song.id])) : []
  );
  const { data: plans } = useMyPastYear(wanted);
  const schedule = useMyScheduledServices(wanted);
  // A plan ahead that isn't known yet would pass for one they have served on.
  if (
    !wanted ||
    plans === undefined ||
    schedule.data === undefined ||
    schedule.hasNextPage
  ) {
    return NONE;
  }
  const own = {
    plans,
    aheadPlanIds: new Set(schedule.entries.map(({ planId }) => planId)),
  };
  const todayKey = formatCalendarDayInTimeZone(currentDate(), timeZone);
  const warmUpId = warmUpIdOf(items);
  return new Map(
    items.flatMap(({ id, song, key }): [string, string][] => {
      const history = song === null ? undefined : histories.get(song.id);
      if (history === undefined || id === warmUpId) {
        return [];
      }
      const startingKey = key?.startingKey ?? "";
      const note = ownSongNote(
        { keys: startingKey === "" ? [] : [startingKey] },
        history,
        own,
        todayKey,
        timeZone,
        (day) => formatCalendarDateLabel(day, timeZone, "monthDay")
      );
      return note === null ? [] : [[id, note]];
    })
  );
};
