import { callForQuery } from "@pcobooster/client/query";
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

import type { PlanReadContext } from "../plan/reads";

const SOURCES_STALE_MS = 300_000;

export const newPlanHref = (serviceTypeId: string): string =>
  `/new-plan?${new URLSearchParams({ serviceTypeId }).toString()}`;

/** What a new plan can start from in one service type. */
export const newPlanReads = {
  /** Every plan, latest first, a page at a time. */
  history: ({ client, scope }: PlanReadContext, serviceTypeId: string) =>
    infiniteQueryOptions({
      queryKey: [scope, "catalog.planHistory", serviceTypeId] as const,
      queryFn: async (context) =>
        await callForQuery(context, client, (api) =>
          api.catalog.planHistory({
            params: { serviceTypeId },
            query: { offset: context.pageParam },
          })
        ),
      initialPageParam: 0,
      getNextPageParam: (page) => page.nextOffset,
      staleTime: SOURCES_STALE_MS,
    }),
  templates: ({ client, scope }: PlanReadContext, serviceTypeId: string) =>
    queryOptions({
      queryKey: [scope, "catalog.planTemplates", serviceTypeId] as const,
      queryFn: async (context) =>
        await callForQuery(context, client, (api) =>
          api.catalog.planTemplates({ params: { serviceTypeId } })
        ),
      staleTime: SOURCES_STALE_MS,
    }),
};
