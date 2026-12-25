import { callForQuery } from "@pcobooster/client/query";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { readSavedMySchedule, writeSavedMySchedule } from "@/lib/agenda-cache";
import { useHydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import { refreshOnReturn } from "@/lib/refresh-on-return";
import { productClient } from "@/product-client";

export const myScheduledServicesKey = () =>
  [...queryKeys.myScheduledPlans(), "services"] as const;

/** Read only the signed-in person's upcoming assignments, one provider page per call. */
export const useMyScheduledServices = (enabled = true) => {
  const queryClient = useQueryClient();
  useHydrateQueryFromCache(myScheduledServicesKey(), readSavedMySchedule);
  const query = useInfiniteQuery({
    queryKey: myScheduledServicesKey(),
    initialPageParam: 0,
    queryFn: async (context) =>
      await callForQuery(context, productClient, (api) =>
        api.people.mySchedule({ query: { offset: context.pageParam } })
      ),
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    staleTime: 60 * 1000,
    enabled,
    refetchOnWindowFocus: refreshOnReturn(queryClient),
  });
  const { data, hasNextPage, isFetching, isError, isStale, fetchNextPage } =
    query;
  useEffect(() => {
    if (data !== undefined && !isFetching && !isStale) {
      writeSavedMySchedule(data.pages);
    }
  }, [data, isFetching, isStale]);
  // Services and My schedule load the person's whole upcoming schedule, without listing other plans.
  useEffect(() => {
    if (enabled && hasNextPage && !isFetching && !isError) {
      void fetchNextPage();
    }
  }, [enabled, hasNextPage, isFetching, isError, fetchNextPage]);
  const entries = query.data?.pages.flatMap((page) => page.entries) ?? [];
  return { ...query, entries };
};
