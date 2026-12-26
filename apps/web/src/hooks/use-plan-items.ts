import { callForQuery } from "@pcobooster/client/query";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";
import { useCallback } from "react";

import { savedPlanItems } from "@/lib/plan-cache";
import { useHydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import { refreshOnReturn } from "@/lib/refresh-on-return";
import { productClient } from "@/product-client";

const PLAN_ITEMS_STALE_TIME_MS = 60 * 1000;

export const createPlanItemsQueryOptions = (
  serviceTypeId: string | null,
  planId: string | null
) => ({
  queryKey: queryKeys.planItems(serviceTypeId, planId),
  queryFn: async (context: QueryFunctionContext) => {
    if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
      return [];
    }

    const items = await callForQuery(context, productClient, (api) =>
      api.planItems.list({ params: { serviceTypeId, planId } })
    );
    savedPlanItems.write(serviceTypeId, planId, items);
    return items;
  },
  staleTime: PLAN_ITEMS_STALE_TIME_MS,
});

export const usePlanItems = (
  serviceTypeId: string | null,
  planId: string | null,
  /** False where a page shows many plans, whose reads would all go out together. */
  refreshesOnReturn = true
) => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.planItems(serviceTypeId, planId);
  const readCachedItems = useCallback(
    () => savedPlanItems.read(serviceTypeId, planId),
    [planId, serviceTypeId]
  );
  useHydrateQueryFromCache(queryKey, readCachedItems);

  return useQuery<PlanItem[]>({
    ...createPlanItemsQueryOptions(serviceTypeId, planId),
    queryKey,
    enabled: isNonEmptyString(serviceTypeId) && isNonEmptyString(planId),
    refetchOnWindowFocus: refreshesOnReturn && refreshOnReturn(queryClient),
  });
};
