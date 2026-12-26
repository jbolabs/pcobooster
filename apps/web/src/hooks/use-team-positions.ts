import { callForQuery } from "@pcobooster/client/query";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";
import { useCallback } from "react";

import { savedTeamPositions } from "@/lib/plan-cache";
import { useHydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import { refreshOnReturn } from "@/lib/refresh-on-return";
import { productClient } from "@/product-client";

const TEAM_POSITIONS_STALE_TIME_MS = 10 * 60 * 1000;

export const createTeamPositionsQueryOptions = (
  serviceTypeId: string | null,
  planId: string | null,
  seriesId: string | null
) => ({
  queryKey: queryKeys.teamPositions(serviceTypeId, planId, seriesId),
  queryFn: async (context: QueryFunctionContext) => {
    if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
      return [];
    }
    const groups = await callForQuery(context, productClient, (api) =>
      api.catalog.teamPositions({
        params: { serviceTypeId, planId },
        query: { seriesId: seriesId ?? undefined },
      })
    );
    savedTeamPositions.write(serviceTypeId, planId, groups);
    return groups;
  },
  staleTime: TEAM_POSITIONS_STALE_TIME_MS,
});

export const useTeamPositions = (
  serviceTypeId: string | null,
  planId: string | null,
  seriesId: string | null
) => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.teamPositions(serviceTypeId, planId, seriesId);
  const readCachedGroups = useCallback(
    () => savedTeamPositions.read(serviceTypeId, planId),
    [planId, serviceTypeId]
  );
  useHydrateQueryFromCache(queryKey, readCachedGroups);

  return useQuery<TeamPositionGroup[]>({
    ...createTeamPositionsQueryOptions(serviceTypeId, planId, seriesId),
    queryKey,
    enabled: isNonEmptyString(serviceTypeId) && isNonEmptyString(planId),
    refetchOnWindowFocus: refreshOnReturn(queryClient),
  });
};
