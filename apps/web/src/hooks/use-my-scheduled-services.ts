import { callForQuery } from "@pcobooster/client/query";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { readSavedMySchedule, writeSavedMySchedule } from "@/lib/agenda-cache";
import { personalServiceRows } from "@/lib/personal-service-rows";
import { useHydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

export const myScheduledServicesKey = () =>
  [...queryKeys.myScheduledPlans(), "services"] as const;

/** Read only the signed-in person's upcoming assignments, one provider page per call. */
export const useMyScheduledServices = () => {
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
  });
  const { data, hasNextPage, isFetching, isError, isStale, fetchNextPage } =
    query;
  useEffect(() => {
    if (data !== undefined && !isFetching && !isStale) {
      writeSavedMySchedule(data.pages);
    }
  }, [data, isFetching, isStale]);
  // "Your services" loads the person's whole upcoming schedule, without listing other plans.
  useEffect(() => {
    if (hasNextPage && !isFetching && !isError) {
      void fetchNextPage();
    }
  }, [hasNextPage, isFetching, isError, fetchNextPage]);
  const entries = query.data?.pages.flatMap((page) => page.entries) ?? [];
  return { ...query, entries, rows: personalServiceRows(entries) };
};
