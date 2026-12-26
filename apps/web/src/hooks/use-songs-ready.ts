import type { SongsSuggestions } from "@pcobooster/contracts/http/songs";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  knownSetsOf,
  songsReadyAgain,
} from "@pcobooster/planning-center-models/songs-ready";
import type { ReadySong } from "@pcobooster/planning-center-models/songs-ready";
import type { Plan, PlanItem } from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { planWindowQueryOptions } from "@/hooks/use-recent-sets";
import { currentDate } from "@/lib/clock";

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
      // Only the sets this browser has read already; choosing a song reads no more of them.
      knownSetsOf(
        {
          plansIn: (window) =>
            queryClient.getQueryData<Plan[]>(
              planWindowQueryOptions(serviceTypeId, window).queryKey
            ),
          itemsOf: (planId) =>
            queryClient.getQueryData<PlanItem[]>(
              createPlanItemsQueryOptions(serviceTypeId, planId).queryKey
            ),
        },
        formatCalendarDayInTimeZone(now, timeZone),
        timeZone
      ),
      { planDate, now, timeZone }
    );
  }, [queryClient, suggestions, serviceTypeId, planDate, timeZone]);
};
