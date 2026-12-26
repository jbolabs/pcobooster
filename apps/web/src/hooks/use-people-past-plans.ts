import {
  PAST_PLANS_STALE_TIME_MS,
  readPeoplePastPlans,
} from "@pcobooster/client/people-past-plans";
import type { PastPlan } from "@pcobooster/contracts/http/people-schemas";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { readFailureOf } from "@/lib/load-failure";
import type { LoadFailure } from "@/lib/load-failure";
import { queryKeys } from "@/lib/query-keys";
import { readQuietly } from "@/lib/read-quietly";
import { productClient } from "@/product-client";

const NOBODY: ReadonlyMap<string, readonly PastPlan[]> = new Map();

export interface PeoplePastPlans {
  /** By person id. Someone missing hasn't been read, which says nothing about them. */
  readonly plans: ReadonlyMap<string, readonly PastPlan[]>;
  /** The way to try a failed read again. */
  readonly failure: LoadFailure | null;
}

/**
 * The plans each person was on in the past year, and the ones ahead. Reads behind everything on
 * screen, unless it is what someone is waiting on; for people who may schedule, since it is
 * about others.
 */
export const usePeoplePastPlans = (
  personIds: readonly string[],
  { enabled, waitedOn = false }: { enabled: boolean; waitedOn?: boolean }
): PeoplePastPlans => {
  const queryClient = useQueryClient();
  const ids = [...new Set(personIds)].toSorted();
  const query = useQuery({
    queryKey: queryKeys.peoplePastPlans(ids),
    queryFn: async ({ signal }) =>
      await readPeoplePastPlans(ids, {
        queryClient,
        client: productClient,
        personKey: queryKeys.personPastPlans,
        batchKey: queryKeys.peoplePastPlansBatch,
        read: async (batch) =>
          await (waitedOn
            ? queryClient.query({ ...batch, retry: false })
            : readQuietly(queryClient, batch, signal)),
      }),
    enabled: enabled && ids.length > 0,
    staleTime: PAST_PLANS_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });
  return { plans: query.data ?? NOBODY, failure: readFailureOf([query]) };
};
