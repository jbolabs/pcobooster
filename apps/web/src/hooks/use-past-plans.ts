import { callForQuery } from "@pcobooster/client/query";
import type { ServicePlanRowServiceType } from "@pcobooster/planning-center-models/service-plans";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { listPastPlans } from "@/lib/past-plans";
import type { ReadHistory } from "@/lib/past-plans";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

const PAST_PLANS_STALE_TIME_MS = 5 * 60 * 1000;

/** Where each service type's next page starts; a service type read to its first plan is absent. */
type PageStarts = Record<string, number>;

/**
 * Plans before `beforeDay` for the given service types, latest first. One page reads up to a
 * hundred plans from every service type that has more, in one request each.
 */
export const usePastPlans = (
  serviceTypes: readonly ServicePlanRowServiceType[],
  beforeDay: string,
  orgTimeZone: string,
  enabled: boolean
) => {
  const serviceTypeIds = serviceTypes.map(({ id }) => id);
  const query = useInfiniteQuery({
    queryKey: queryKeys.pastPlans(serviceTypeIds),
    queryFn: async (context) =>
      await Promise.all(
        Object.entries(context.pageParam).map(
          async ([serviceTypeId, offset]) => ({
            serviceTypeId,
            ...(await callForQuery(context, productClient, (api) =>
              api.catalog.planHistory({
                params: { serviceTypeId },
                query: { offset },
              })
            )),
          })
        )
      ),
    initialPageParam: Object.fromEntries(serviceTypeIds.map((id) => [id, 0])),
    getNextPageParam: (page): PageStarts | null => {
      const starts = page.flatMap(({ serviceTypeId, nextOffset }) =>
        nextOffset === null ? [] : [[serviceTypeId, nextOffset] as const]
      );
      return starts.length === 0 ? null : Object.fromEntries(starts);
    },
    enabled: enabled && serviceTypeIds.length > 0,
    staleTime: PAST_PLANS_STALE_TIME_MS,
  });

  const { data } = query;
  const past = useMemo(() => {
    if (!enabled || data === undefined) {
      return null;
    }
    const histories = serviceTypes.map((serviceType): ReadHistory => {
      const pages = data.pages.flatMap((page) =>
        page.filter(({ serviceTypeId }) => serviceTypeId === serviceType.id)
      );
      return {
        serviceType,
        plans: pages.flatMap(({ plans }) => plans),
        hasMore: pages.at(-1)?.nextOffset !== null,
      };
    });
    return listPastPlans(histories, beforeDay, orgTimeZone);
  }, [beforeDay, data, enabled, orgTimeZone, serviceTypes]);

  return { past, query };
};
