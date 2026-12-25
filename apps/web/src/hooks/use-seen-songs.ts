import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  itemChangeNote,
  seenSongsOf,
  seeSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import type {
  RemovedSong,
  SeenSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import { listsEverySong } from "@pcobooster/planning-center-models/songs-to-learn";
import type { SongsToLearnDay } from "@pcobooster/planning-center-models/songs-to-learn";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useEffect, useMemo } from "react";

import { useBrowserStorage } from "@/hooks/use-browser-storage";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanItems } from "@/hooks/use-plan-items";
import { currentDate } from "@/lib/clock";
import {
  parseSeenPlans,
  rememberSeenSong,
  rememberSeenSongs,
  SEEN_SONGS_STORAGE_KEY,
} from "@/lib/seen-songs";

/** Today in the congregation's calendar, which decides how long a change stays marked. */
export const useSeenSongsDay = (): string =>
  formatCalendarDayInTimeZone(currentDate(), useOrganizationTimeZone());

/** Compares plans' songs with what this browser last showed the person. */
export const useCompareSongs = () => {
  const [stored] = useBrowserStorage(SEEN_SONGS_STORAGE_KEY);
  const plans = useMemo(() => parseSeenPlans(stored), [stored]);
  const today = useSeenSongsDay();
  return (planId: string, items: readonly PlanItem[]): SeenSongs =>
    seeSongs(seenSongsOf(plans, planId), items, today);
};

/**
 * One plan's songs with what changed, remembered once they have been `shown`. It reads the items
 * itself: a list handed down can be a render older than the person's own change, which would then
 * pass for someone else's.
 */
export const useSeenSongs = (
  serviceTypeId: string | null,
  planId: string | null,
  shown = true
): SeenSongs => {
  const { data: items } = usePlanItems(serviceTypeId, planId);
  const compare = useCompareSongs();
  const today = useSeenSongsDay();
  useEffect(() => {
    if (shown && planId !== null && items !== undefined) {
      rememberSeenSongs(planId, items, today);
    }
  }, [planId, items, today, shown]);
  return planId === null || items === undefined ? {} : compare(planId, items);
};

/** What changed about the one item on screen, which alone counts as seen. */
export const useSeenSong = (
  serviceTypeId: string,
  planId: string,
  item: PlanItem
): string | null => {
  const { data: items } = usePlanItems(serviceTypeId, planId);
  const compare = useCompareSongs();
  const today = useSeenSongsDay();
  const { id: itemId } = item;
  useEffect(() => {
    if (items !== undefined) {
      rememberSeenSong(planId, items, itemId, today);
    }
  }, [planId, items, itemId, today]);
  return items === undefined
    ? null
    : itemChangeNote(item, compare(planId, items));
};

export interface PlanSongs {
  readonly planId: string;
  /** The whole plan, null until it is read. */
  readonly allItems: readonly PlanItem[] | null;
  /** The items this person is there for. */
  readonly items: readonly PlanItem[];
  /** The songs taken off it since they last looked. */
  readonly removed: readonly RemovedSong[];
}

/**
 * Remembers each plan whose songs are all among the days `shown`. One with a song still folded
 * away keeps its marks until that is opened.
 */
export const useRememberListedSongs = (
  days: readonly SongsToLearnDay[],
  plans: readonly PlanSongs[],
  shown: boolean
): void => {
  const today = useSeenSongsDay();
  useEffect(() => {
    if (!shown) {
      return;
    }
    for (const { planId, allItems, items, removed } of plans) {
      if (allItems !== null && listsEverySong(days, items, removed)) {
        rememberSeenSongs(planId, allItems, today);
      }
    }
  }, [days, plans, shown, today]);
};
