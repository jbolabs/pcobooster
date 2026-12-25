import { callForQuery } from "@pcobooster/client/query";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";

import { savedPlanTimes } from "@/lib/plan-cache";
import { useHydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import { refreshOnReturn } from "@/lib/refresh-on-return";
import { productClient } from "@/product-client";

const PLAN_TIMES_STALE_TIME_MS = 60 * 1000;

export const createPlanTimesQueryOptions = (
  serviceTypeId: string | null,
  planId: string | null
) => ({
  queryKey: queryKeys.planTimes(serviceTypeId, planId),
  queryFn: async (context: QueryFunctionContext) => {
    if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
      return [];
    }

    const times = await callForQuery(context, productClient, (api) =>
      api.planTimes.list({ params: { serviceTypeId, planId } })
    );
    savedPlanTimes.write(serviceTypeId, planId, times);
    return times;
  },
  staleTime: PLAN_TIMES_STALE_TIME_MS,
});

export const usePlanTimes = (
  serviceTypeId: string | null,
  planId: string | null
) => {
  const queryClient = useQueryClient();
  const options = createPlanTimesQueryOptions(serviceTypeId, planId);
  useHydrateQueryFromCache(options.queryKey, () =>
    savedPlanTimes.read(serviceTypeId, planId)
  );
  return useQuery<PlanTime[]>({
    ...options,
    enabled: isNonEmptyString(serviceTypeId) && isNonEmptyString(planId),
    refetchOnWindowFocus: refreshOnReturn(queryClient),
  });
};
