import { callForQuery } from "@pcobooster/client/query";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { Plan } from "@pcobooster/planning-center-models/types";
import { useQuery } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";
import { useCallback } from "react";

import { savedPlanDetails } from "@/lib/plan-cache";
import { useHydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import {
  readCachedPlansEntry,
  writeCachedPlans,
} from "@/lib/schedule-catalog-cache";
import { productClient } from "@/product-client";

/** One service type's upcoming plans, for reads that run several at once. */
export const createPlansQueryOptions = (serviceTypeId: string) => ({
  queryKey: queryKeys.plans(serviceTypeId),
  queryFn: async (context: QueryFunctionContext): Promise<Plan[]> => {
    const plans = await callForQuery(context, productClient, (api) =>
      api.catalog.plans({ params: { serviceTypeId } })
    );
    writeCachedPlans(serviceTypeId, plans);
    return plans;
  },
  // 5 minutes
  staleTime: 5 * 60 * 1000,
});

export const usePlans = (serviceTypeId: string | null) => {
  const queryKey = queryKeys.plans(serviceTypeId);
  const readCachedPlans = useCallback(
    () => readCachedPlansEntry(serviceTypeId),
    [serviceTypeId]
  );
  useHydrateQueryFromCache(queryKey, readCachedPlans);

  return useQuery<Plan[]>({
    ...createPlansQueryOptions(serviceTypeId ?? ""),
    queryKey,
    enabled: isNonEmptyString(serviceTypeId),
  });
};

/** Plans listed on each side of the open plan in the plan header; matches the API's limit. */
export const ADJACENT_PLANS_LIMIT = 4;

const PLAN_DETAILS_STALE_TIME_MS = 5 * 60 * 1000;

/** One plan's details, for plans outside the upcoming list (past plans, far-off ones). */
export const usePlanDetails = (
  serviceTypeId: string,
  planId: string,
  enabled: boolean
) => {
  const queryKey = queryKeys.planDetails(serviceTypeId, planId);
  useHydrateQueryFromCache<Plan | null>(queryKey, () =>
    savedPlanDetails.read(serviceTypeId, planId)
  );
  return useQuery<Plan | null>({
    queryKey,
    queryFn: async (context) => {
      const plan = await callForQuery(context, productClient, (api) =>
        api.catalog.plan({ params: { serviceTypeId, planId } })
      );
      if (plan !== null) {
        savedPlanDetails.write(serviceTypeId, planId, plan);
      }
      return plan;
    },
    enabled,
    staleTime: PLAN_DETAILS_STALE_TIME_MS,
  });
};

/** The nearest plans before or after one plan, nearest first. */
export const createAdjacentPlansQueryOptions = (
  serviceTypeId: string,
  planId: string,
  direction: "previous" | "next"
) => ({
  queryKey: queryKeys.adjacentPlans(serviceTypeId, planId, direction),
  queryFn: async (context: QueryFunctionContext): Promise<Plan[]> =>
    await callForQuery(context, productClient, (api) =>
      api.catalog.adjacentPlans({
        params: { serviceTypeId, planId },
        query: { direction },
      })
    ),
  staleTime: PLAN_DETAILS_STALE_TIME_MS,
});
