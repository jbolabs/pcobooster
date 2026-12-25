import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  seenSongsOf,
  seeSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import type { SeenSongs } from "@pcobooster/planning-center-models/seen-songs";
import { listsEverySong } from "@pcobooster/planning-center-models/songs-to-learn";
import type { SongsToLearnDay } from "@pcobooster/planning-center-models/songs-to-learn";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useEffect, useMemo } from "react";

import { useBrowserStorage } from "@/hooks/use-browser-storage";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { currentDate } from "@/lib/clock";
import {
  parseSeenPlans,
  rememberOwnSongs,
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

/** One plan's songs with what changed, remembered once they have been `shown`. */
export const useSeenSongs = (
  planId: string,
  items: readonly PlanItem[],
  shown: boolean
): SeenSongs => {
  const compare = useCompareSongs();
  const today = useSeenSongsDay();
  useEffect(() => {
    if (shown) {
      rememberSeenSongs(planId, items, today);
    }
  }, [planId, items, today, shown]);
  return compare(planId, items);
};

/** Keeps the songs of a plan someone is changing up to date, so their own changes go unmarked. */
export const useRememberOwnSongs = (
  planId: string | null,
  items: readonly PlanItem[] | undefined
): void => {
  const today = useSeenSongsDay();
  useEffect(() => {
    if (planId !== null && items !== undefined) {
      rememberOwnSongs(planId, items, today);
    }
  }, [planId, items, today]);
};

export interface PlanSongs {
  readonly planId: string;
  /** The whole plan, null until it is read. */
  readonly allItems: readonly PlanItem[] | null;
  /** The items this person is there for. */
  readonly items: readonly PlanItem[];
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
    for (const { planId, allItems, items } of plans) {
      if (allItems !== null && listsEverySong(days, items)) {
        rememberSeenSongs(planId, allItems, today);
      }
    }
  }, [days, plans, shown, today]);
};
