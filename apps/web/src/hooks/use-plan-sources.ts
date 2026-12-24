import { callForQuery } from "@pcobooster/client/query";
import type { PlanHistoryPage } from "@pcobooster/contracts/http/catalog";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

const PLAN_SOURCES_STALE_TIME_MS = 5 * 60 * 1000;

/** A service type's plans, latest first, a page at a time. */
export const usePlanHistory = (serviceTypeId: string) =>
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
