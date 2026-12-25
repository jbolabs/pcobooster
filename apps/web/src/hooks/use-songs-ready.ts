import type { SongsSuggestions } from "@pcobooster/contracts/http/songs";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  setWindows,
  splitSets,
} from "@pcobooster/planning-center-models/recent-sets";
import type {
  DatedPlan,
  SetSongs,
} from "@pcobooster/planning-center-models/recent-sets";
import { songsReadyAgain } from "@pcobooster/planning-center-models/songs-ready";
import type {
  KnownSets,
  ReadySong,
} from "@pcobooster/planning-center-models/songs-ready";
import type { Plan, PlanItem } from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { planWindowQueryOptions } from "@/hooks/use-recent-sets";
import { currentDate } from "@/lib/clock";

/** As far back as a song still counts as known. */
const WINDOWS_BACK = 3;

/** The sets this browser has read already; choosing a song reads no more of them. */
const readKnownSets = (
  queryClient: QueryClient,
  serviceTypeId: string,
  todayKey: string,
  timeZone: string
): KnownSets => {
  const itemsOf = (plan: DatedPlan): SetSongs[] => {
    const items = queryClient.getQueryData<PlanItem[]>(
      createPlanItemsQueryOptions(serviceTypeId, plan.id).queryKey
    );
    return items === undefined ? [] : [{ plan, items }];
  };
  const sets: SetSongs[] = [];
  let completeSince: string | null = null;
  let isComplete = true;
  for (const window of setWindows(todayKey, WINDOWS_BACK, {
    monthAfter: true,
  })) {
    const plans = queryClient.getQueryData<Plan[]>(
      planWindowQueryOptions(serviceTypeId, window).queryKey
    );
    const { upcoming, past } = splitSets(plans ?? [], todayKey, timeZone);
    sets.push(...upcoming.flatMap(itemsOf));
    if (window.startDay < todayKey) {
      const held = past.flatMap(itemsOf);
      isComplete &&= plans !== undefined && held.length === past.length;
      if (isComplete) {
        sets.push(...held);
        completeSince = window.startDay;
      }
    }
  }
  return { sets, completeSince };
};

/** What to offer first for a plan: songs rested a month or more that the team still knows. */
export const useSongsReady = (
  suggestions: SongsSuggestions | undefined,
  serviceTypeId: string | null,
  planDate: Date | null
): readonly ReadySong[] => {
  const queryClient = useQueryClient();
  const timeZone = useOrganizationTimeZone();
  return useMemo(() => {
    if (
      suggestions === undefined ||
      serviceTypeId === null ||
      planDate === null
    ) {
      return [];
    }
    const now = currentDate();
    return songsReadyAgain(
      [
        ...suggestions.recentlyPlayed,
        ...suggestions.comingUp,
        ...suggestions.resting,
      ],
      readKnownSets(
        queryClient,
        serviceTypeId,
        formatCalendarDayInTimeZone(now, timeZone),
        timeZone
      ),
      { planDate, now, timeZone }
    );
  }, [queryClient, suggestions, serviceTypeId, planDate, timeZone]);
};
