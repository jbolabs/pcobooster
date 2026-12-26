import { batchHasAnswered } from "@pcobooster/client/query";
import type { PeopleDashboardActivity } from "@pcobooster/contracts/http/people-schemas";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useMemo } from "react";

import {
  ACTIVITY_STALE_TIME_MS,
  peopleActivityQueryOptions,
} from "@/hooks/use-people-dashboard";
import { chunkPersonIds } from "@/lib/people-dashboard";
import { readCachedPeopleDashboardActivity } from "@/lib/people-dashboard-cache";
import { hydrateQueryFromCache } from "@/lib/query-cache-hydration";

/** Each person costs a request, again after a change to anyone in their batch. */
const BATCH_SIZE = 8;

const currentTime = () => Date.now();

type TirednessDays = PeopleDashboardActivity["tirednessDays"];

interface TeamTiredness {
  readonly daysById: ReadonlyMap<string, TirednessDays>;
  readonly isPending: boolean;
}

const combineBatches = (
  results: UseQueryResult<PeopleDashboardActivity[]>[]
): TeamTiredness => ({
  daysById: new Map(
    results.flatMap(({ data }) =>
      (data ?? []).map(({ id, tirednessDays }) => [id, tirednessDays] as const)
    )
  ),
  isPending: results.some(({ isPending }) => isPending),
});

/**
 * The days behind how tired each of a team is, by person id, a few people at a time. People
 * whose schedules can't be read are left out.
 */
export const useTeamTiredness = (
  members: readonly { readonly id: string }[],
  enabled: boolean
): TeamTiredness => {
  const queryClient = useQueryClient();
  // Fixed for the visit, so a batch read during it stays answered as it ages.
  const freshSince = useMemo(() => currentTime() - ACTIVITY_STALE_TIME_MS, []);
  const batches = enabled
    ? chunkPersonIds(
        members.map(({ id }) => id),
        BATCH_SIZE
      )
    : [];
  for (const personIds of batches) {
    hydrateQueryFromCache(
      queryClient,
      peopleActivityQueryOptions(personIds).queryKey,
      () => readCachedPeopleDashboardActivity(personIds)
    );
  }
  return useQueries({
    queries: batches.map((personIds, index) => {
      const ahead = batches[index - 1];
      return {
        ...peopleActivityQueryOptions(personIds),
        enabled:
          ahead === undefined ||
          batchHasAnswered(
            queryClient.getQueryState(
              peopleActivityQueryOptions(ahead).queryKey
            ),
            freshSince
          ),
      };
    }),
    combine: combineBatches,
  });
};
