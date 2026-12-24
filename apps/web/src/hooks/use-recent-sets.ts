import { callForQuery } from "@pcobooster/client/query";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import type { Plan } from "@pcobooster/planning-center-models/types";
import { useQueries } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";
import { useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { currentDate } from "@/lib/clock";
import { queryKeys } from "@/lib/query-keys";
import { setWindows, splitSets } from "@/lib/recent-sets";
import type { SetWindow } from "@/lib/recent-sets";
import { productClient } from "@/product-client";

export const planWindowQueryOptions = (
  serviceTypeId: string,
  { startDay, days }: SetWindow
) => ({
  queryKey: queryKeys.planWindow(serviceTypeId, startDay, days),
  queryFn: async (context: QueryFunctionContext): Promise<Plan[]> =>
    await callForQuery(context, productClient, (api) =>
      api.catalog.planWindow({
        params: { serviceTypeId },
        query: { startDay, days },
      })
    ),
  staleTime: 5 * 60 * 1000,
});

/** One service type's plans around today, split into what's coming up and what was played. */
export const useRecentSets = (
  serviceTypeId: string | null,
  pastWindows: number
) => {
  const timeZone = useOrganizationTimeZone();
  const todayKey = formatCalendarDayInTimeZone(currentDate(), timeZone);
  const { plans, ...state } = useQueries({
    queries:
      serviceTypeId === null
        ? []
        : setWindows(todayKey, pastWindows).map((window) =>
            planWindowQueryOptions(serviceTypeId, window)
          ),
    combine: (results) => {
      const failed = results.filter(({ isError }) => isError);
      return {
        plans: results.flatMap(({ data }) => data ?? []),
        isPending: results.some(({ isPending }) => isPending),
        isFetching: results.some(({ isFetching }) => isFetching),
        error: failed[0]?.error ?? null,
        retry: () => {
          for (const result of failed) {
            void result.refetch();
          }
        },
      };
    },
  });
  const sets = useMemo(
    () => splitSets(plans, todayKey, timeZone),
    [plans, timeZone, todayKey]
  );
  return { ...sets, ...state, timeZone };
};
