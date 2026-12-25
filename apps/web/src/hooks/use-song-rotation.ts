import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  setWindows,
  splitSets,
} from "@pcobooster/planning-center-models/recent-sets";
import type { DatedPlan } from "@pcobooster/planning-center-models/recent-sets";
import { buildSongRotation } from "@pcobooster/planning-center-models/song-rotation";
import type { RotationRow } from "@pcobooster/planning-center-models/song-rotation";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useQueries } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { planWindowQueryOptions } from "@/hooks/use-recent-sets";
import { PAST_ITEMS_STALE_TIME_MS } from "@/hooks/use-usual-length";
import { currentDate } from "@/lib/clock";

/** A page is about eight weeks: two 30-day windows of plans, two weeks ahead always included. */
const WINDOWS_PER_PAGE = 2;
/** Each service is one read, so a church with services most days gets fewer weeks a page. */
const SERVICES_PER_PAGE = 12;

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

export interface SongRotation {
  /** Latest first; the first `upcomingCount` are still ahead. */
  readonly services: readonly DatedPlan[];
  readonly upcomingCount: number;
  readonly rows: readonly RotationRow[];
}

/**
 * One service type's songs against its services around today, `pages` of them back. A page
 * joins the grid once all of it is read, so counts are never of half a page and rows move once.
 */
export const useSongRotation = (serviceTypeId: string, pages: number) => {
  const timeZone = useOrganizationTimeZone();
  const todayKey = formatCalendarDayInTimeZone(currentDate(), timeZone);
  const planWindows = useQueries({
    queries: setWindows(todayKey, pages * WINDOWS_PER_PAGE).map((window) =>
      planWindowQueryOptions(serviceTypeId, window)
    ),
    combine: (results) => ({
      ...readsState(results),
      plans: results.map(({ data }) => data),
      settled: results.map(isSettled),
      isReading: results.some(({ isPending }) => isPending),
    }),
  });
  /** Each page's services, later pages holding the earlier ones too. */
  const plansByPage = useMemo(
    () =>
      Array.from({ length: pages }, (_, index) => {
        const { upcoming, past } = splitSets(
          planWindows.plans
            .slice(0, 1 + (index + 1) * WINDOWS_PER_PAGE)
            .flatMap((plans) => plans ?? []),
          todayKey,
          timeZone
        );
        return {
          upcoming: upcoming.toReversed(),
          past: past.slice(0, (index + 1) * SERVICES_PER_PAGE),
        };
      }),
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

  const rotation = useMemo((): SongRotation | null => {
    const planIds = [...wanted.upcoming, ...wanted.past].map(({ id }) => id);
    const itemsByPlan = new Map<string, PlanItem[] | undefined>(
      planIds.map((id, index) => [id, runSheets.items[index]])
    );
    const settledPlans = new Set(
      planIds.filter((_, index) => runSheets.settled[index])
    );
    const page = plansByPage.findLast(
      ({ upcoming, past }, index) =>
        planWindows.settled
          .slice(0, 1 + (index + 1) * WINDOWS_PER_PAGE)
          .every(Boolean) &&
        [...upcoming, ...past].every(({ id }) => settledPlans.has(id))
    );
    if (page === undefined) {
      return null;
    }
    // A service whose songs didn't load is left out: a blank column would read as not played.
    const isRead = ({ id }: DatedPlan) => itemsByPlan.get(id) !== undefined;
    const upcoming = page.upcoming.filter(isRead);
    const services = [...upcoming, ...page.past.filter(isRead)];
    return {
      services,
      upcomingCount: upcoming.length,
      rows: buildSongRotation(
        services.map(({ id, sortDate }) => ({
          sortDate,
          items: itemsByPlan.get(id) ?? [],
        })),
        upcoming.length
      ),
    };
  }, [
    planWindows.settled,
    plansByPage,
    runSheets.items,
    runSheets.settled,
    wanted.past,
    wanted.upcoming,
  ]);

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
