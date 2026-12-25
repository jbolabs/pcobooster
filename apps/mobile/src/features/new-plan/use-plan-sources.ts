import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  datePlans,
  nextPlanDay,
  reachesLastYear,
} from "@pcobooster/planning-center-models/new-plan";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { useProductClient } from "../../app-shell/queries";
import {
  useReadVisibility,
  useVisibleQuery as useQuery,
} from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { newPlanReads } from "./reads";

/**
 * A service type's plans, for something on `chosenDay` (the next open one until one is chosen).
 * Earlier plans keep loading until last year's service for that day would be among them.
 */
export const useEarlierPlans = (serviceTypeId: string, chosenDay?: string) => {
  const context = useProductClient();
  const visible = useReadVisibility();
  const timeZone = useOrgTimeZone();
  const today = formatCalendarDayInTimeZone(useClock().now(), timeZone);
  const history = useInfiniteQuery({
    ...newPlanReads.history(context, serviceTypeId),
    enabled: visible,
    subscribed: visible,
  });

  const plans = datePlans(
    history.data?.pages.flatMap((page) => page.plans) ?? [],
    timeZone
  );
  const plannedDays = plans.map((dated) => dated.day);
  const day = chosenDay ?? nextPlanDay(plannedDays, today);

  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = history;
  const lastYearMissing =
    hasNextPage && !isError && !reachesLastYear(plannedDays, day);
  useEffect(() => {
    if (visible && lastYearMissing && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [fetchNextPage, isFetchingNextPage, lastYearMissing, visible]);

  return {
    history,
    plans,
    pastPlans: plans.filter((dated) => dated.day <= today),
    plannedDays,
    day,
    reachingBack: lastYearMissing,
  };
};

/** What a service type's new plan can start from, and the day it is for. */
export const usePlanSources = (serviceTypeId: string, chosenDay?: string) => {
  const context = useProductClient();
  const templates = useQuery(newPlanReads.templates(context, serviceTypeId));
  return { ...useEarlierPlans(serviceTypeId, chosenDay), templates };
};

export type PlanSources = ReturnType<typeof usePlanSources>;
