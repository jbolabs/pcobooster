import { callForQuery } from "@pcobooster/client/query";
import type { PlanHistoryPage } from "@pcobooster/contracts/http/catalog";
import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import {
  datePlans,
  nextPlanDay,
} from "@pcobooster/planning-center-models/new-plan";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { currentDate } from "@/lib/clock";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** Easter moves by up to five weeks, so last year's can be this many days back. */
const OCCASION_REACH_DAYS = 400;
const PLAN_SOURCES_STALE_TIME_MS = 5 * 60 * 1000;

/** A service type's plans, latest first, a page at a time. */
const usePlanHistory = (serviceTypeId: string) =>
  useInfiniteQuery({
    queryKey: queryKeys.planHistory(serviceTypeId),
    queryFn: async (context): Promise<PlanHistoryPage> =>
      await callForQuery(context, productClient, (api) =>
        api.catalog.planHistory({
          params: { serviceTypeId },
          query: { offset: context.pageParam },
        })
      ),
    initialPageParam: 0,
    getNextPageParam: (page) => page.nextOffset,
    staleTime: PLAN_SOURCES_STALE_TIME_MS,
  });

export const usePlanTemplates = (serviceTypeId: string) =>
  useQuery({
    queryKey: queryKeys.planTemplates(serviceTypeId),
    queryFn: async (context) =>
      await callForQuery(context, productClient, (api) =>
        api.catalog.planTemplates({ params: { serviceTypeId } })
      ),
    staleTime: PLAN_SOURCES_STALE_TIME_MS,
  });

/**
 * A service type's plans, and the day a plan is for (the next open one until one is chosen).
 * Earlier plans keep loading until last year's service for that day would be among them.
 */
export const useEarlierPlans = (serviceTypeId: string, chosenDay?: string) => {
  const orgTimeZone = useOrganizationTimeZone();
  const history = usePlanHistory(serviceTypeId);

  const today = formatCalendarDayInTimeZone(currentDate(), orgTimeZone);
  const plans = datePlans(
    history.data?.pages.flatMap((page) => page.plans) ?? [],
    orgTimeZone
  );
  const plannedDays = plans.map((dated) => dated.day);
  const day = chosenDay ?? nextPlanDay(plannedDays, today);

  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = history;
  const oldestDay = plannedDays.at(-1);
  const lastYearMissing =
    hasNextPage &&
    !isError &&
    oldestDay !== undefined &&
    oldestDay > addCalendarDaysToDayKey(day, -OCCASION_REACH_DAYS);
  useEffect(() => {
    if (lastYearMissing && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [fetchNextPage, isFetchingNextPage, lastYearMissing]);

  return {
    history,
    plans,
    pastPlans: plans.filter((dated) => dated.day <= today),
    day,
    dayTaken: plannedDays.includes(day),
    reachingBack: lastYearMissing,
  };
};
