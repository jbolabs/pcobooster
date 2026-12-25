import { callForQuery } from "@pcobooster/client/query";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  setsAhead,
  setWindows,
  splitSets,
} from "@pcobooster/planning-center-models/recent-sets";
import type { SetWindow } from "@pcobooster/planning-center-models/recent-sets";
import type { Plan } from "@pcobooster/planning-center-models/types";
import { useQueries } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSavedPlaceholder } from "@/hooks/use-saved-placeholder";
import { savedSetPlans } from "@/lib/agenda-cache";
import { currentDate } from "@/lib/clock";
import { queryKeys } from "@/lib/query-keys";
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

/**
 * One service type's plans around today, split into what's coming up and what was played. Opens
 * on the plans this browser saved last while the current ones load.
 */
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
        : setWindows(todayKey, pastWindows, { monthAfter: true }).map(
            (window) => planWindowQueryOptions(serviceTypeId, window)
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
  const opening = pastWindows === 1;
  const { isPending, error } = state;
  useEffect(() => {
    if (serviceTypeId !== null && opening && !isPending && error === null) {
      savedSetPlans.write(serviceTypeId, plans);
    }
  }, [serviceTypeId, opening, isPending, error, plans]);
  const readSavedPlans = useSavedPlaceholder(savedSetPlans, serviceTypeId);
  const sets = useMemo(() => {
    const { upcoming, past } = splitSets(
      (opening && isPending ? readSavedPlans() : undefined) ?? plans,
      todayKey,
      timeZone
    );
    return { upcoming: setsAhead(upcoming, todayKey, timeZone), past };
  }, [opening, isPending, readSavedPlans, plans, timeZone, todayKey]);
  return {
    ...sets,
    ...state,
    timeZone,
    /** The first day looked at. */
    since: setWindows(todayKey, pastWindows).at(-1)?.startDay ?? todayKey,
  };
};
