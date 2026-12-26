import { callForQuery } from "@pcobooster/client/query";
import type { PlanHistoryPage } from "@pcobooster/contracts/http/catalog";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  datePlans,
  nextPlanDay,
  reachesLastYear,
} from "@pcobooster/planning-center-models/new-plan";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { currentDate } from "@/lib/clock";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

const PLAN_SOURCES_STALE_TIME_MS = 5 * 60 * 1000;

/** A service type's plans, latest first, a page at a time. */
const usePlanHistory = (serviceTypeId: string, enabled = true) =>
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
    enabled,
    staleTime: PLAN_SOURCES_STALE_TIME_MS,
  });

/** Reads earlier pages for as long as something wanted is missing from the ones read. */
const useReadBack = (
  {
    hasNextPage,
    isFetchingNextPage,
    isError,
    fetchNextPage,
  }: ReturnType<typeof usePlanHistory>,
  isMissing: boolean
): boolean => {
  const readsBack = hasNextPage && !isError && isMissing;
  useEffect(() => {
    if (readsBack && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [fetchNextPage, isFetchingNextPage, readsBack]);
  return readsBack;
};

/**
 * A service type's plans before today, back to at least `oldestDay` when it has that many. Reads
 * nothing while that is null.
 */
export const usePastPlans = (
  serviceTypeId: string,
  oldestDay: string | null
) => {
  const orgTimeZone = useOrganizationTimeZone();
  const history = usePlanHistory(serviceTypeId, oldestDay !== null);
  const today = formatCalendarDayInTimeZone(currentDate(), orgTimeZone);
  const plans = useMemo(
    () =>
      datePlans(
        history.data?.pages.flatMap((page) => page.plans) ?? [],
        orgTimeZone
      ),
    [history.data, orgTimeZone]
  );
  const readsBack = useReadBack(
    history,
    oldestDay !== null && (plans.at(-1)?.day ?? today) > oldestDay
  );
  return {
    history,
    /** Undefined until they reach far enough back. */
    pastPlans:
      history.data === undefined || readsBack
        ? undefined
        : plans.filter(({ day }) => day < today),
  };
};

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

  const lastYearMissing = useReadBack(
    history,
    !reachesLastYear(plannedDays, day)
  );

  return {
    history,
    plans,
    pastPlans: plans.filter((dated) => dated.day <= today),
    plannedDays,
    day,
    reachingBack: lastYearMissing,
  };
};
