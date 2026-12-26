import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { setWindows } from "@pcobooster/planning-center-models/recent-sets";
import {
  ROTATION_WINDOWS_PER_PAGE,
  rotationOfPages,
  rotationPages,
} from "@pcobooster/planning-center-models/song-rotation";
import { useQueries } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { planWindowQueryOptions } from "@/hooks/use-recent-sets";
import { PAST_ITEMS_STALE_TIME_MS } from "@/hooks/use-usual-length";
import { currentDate } from "@/lib/clock";

interface ReadsState {
  readonly error: Error | null;
  readonly isRetrying: boolean;
  readonly retry: () => void;
}

/** Reads that failed with nothing to show for them; one with earlier data still has an answer. */
const readsState = (results: readonly UseQueryResult[]): ReadsState => {
  const failed = results.filter(
    ({ isError, data }) => isError && data === undefined
  );
  return {
    error: failed[0]?.error ?? null,
    isRetrying: failed.some(({ isFetching }) => isFetching),
    retry: () => {
      for (const { refetch } of failed) {
        void refetch();
      }
    },
  };
};

/** Read, or failed once: a retry reads as pending again, and must not take the grid away. */
const isSettled = ({
  isPending,
  errorUpdateCount,
}: Pick<UseQueryResult, "isPending" | "errorUpdateCount">): boolean =>
  !isPending || errorUpdateCount > 0;

/** One service type's songs against its services around today, `pages` of them back. */
export const useSongRotation = (serviceTypeId: string, pages: number) => {
  const timeZone = useOrganizationTimeZone();
  const todayKey = formatCalendarDayInTimeZone(currentDate(), timeZone);
  const planWindows = useQueries({
    queries: setWindows(todayKey, pages * ROTATION_WINDOWS_PER_PAGE).map(
      (window) => planWindowQueryOptions(serviceTypeId, window)
    ),
    combine: (results) => ({
      ...readsState(results),
      plans: results.map(({ data }) => data),
      settled: results.map(isSettled),
      isReading: results.some(({ isPending }) => isPending),
    }),
  });
  const plansByPage = useMemo(
    () => rotationPages(planWindows.plans, pages, todayKey, timeZone),
    [pages, planWindows.plans, timeZone, todayKey]
  );
  const wanted = plansByPage.at(-1) ?? { upcoming: [], past: [] };
  const runSheets = useQueries({
    queries: [
      ...wanted.upcoming.map(({ id }) =>
        createPlanItemsQueryOptions(serviceTypeId, id)
      ),
      ...wanted.past.map(({ id }) => ({
        ...createPlanItemsQueryOptions(serviceTypeId, id),
        staleTime: PAST_ITEMS_STALE_TIME_MS,
      })),
    ],
    combine: (results) => ({
      ...readsState(results),
      items: results.map(({ data }) => data),
      settled: results.map(isSettled),
      isReading: results.some(({ isPending }) => isPending),
    }),
  });

  const rotation = useMemo(
    () =>
      rotationOfPages(
        plansByPage,
        planWindows.settled,
        new Map(
          [...wanted.upcoming, ...wanted.past].map(({ id }, index) => [
            id,
            {
              items: runSheets.items[index],
              isSettled: runSheets.settled[index] ?? false,
            },
          ])
        )
      ),
    [
      planWindows.settled,
      plansByPage,
      runSheets.items,
      runSheets.settled,
      wanted.past,
      wanted.upcoming,
    ]
  );

  return {
    rotation,
    timeZone,
    isReading: planWindows.isReading || runSheets.isReading,
    error: planWindows.error ?? runSheets.error,
    isRetrying: planWindows.isRetrying || runSheets.isRetrying,
    retry: () => {
      planWindows.retry();
      runSheets.retry();
    },
  };
};
