import { buildServicePlanRows } from "@pcobooster/planning-center-models/service-plans";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { useQueries, useQueryClient } from "@tanstack/react-query";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlansQueryOptions } from "@/hooks/use-plans";
import { orderPlansFromToday } from "@/lib/command-search";
import { isWaiting } from "@/lib/is-waiting";
import { hydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { readCachedPlansEntry } from "@/lib/schedule-catalog-cache";

/** Every plan from today on across these service types, soonest first. */
export const useUpcomingPlans = (
  serviceTypes: readonly ServiceType[],
  { enabled, now }: { enabled: boolean; now: Date }
) => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const lists = useQueries({
    queries: serviceTypes.map(({ id }) => {
      const options = createPlansQueryOptions(id);
      hydrateQueryFromCache(queryClient, options.queryKey, () =>
        readCachedPlansEntry(id)
      );
      return { ...options, enabled };
    }),
  });
  const plansByType = new Map(
    serviceTypes.map(({ id }, index) => [id, lists[index]?.data ?? []])
  );
  const { upcoming } = orderPlansFromToday(
    buildServicePlanRows(
      [...serviceTypes],
      ({ id }) => plansByType.get(id) ?? [],
      new Set(plansByType.keys())
    ),
    orgTimeZone,
    now
  );
  return {
    plans: upcoming,
    loading: lists.some(isWaiting),
    /** Only some service types loaded, so the list may be missing plans. */
    failed: lists.some((list) => list.isError),
    retry: () => {
      for (const list of lists) {
        if (list.isError) {
          void list.refetch();
        }
      }
    },
  };
};
