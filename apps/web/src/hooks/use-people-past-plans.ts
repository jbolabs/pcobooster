import { callForQuery, isQueryFresh } from "@pcobooster/client/query";
import { inTurn } from "@pcobooster/client/quiet-reads";
import type {
  PastPlan,
  PastPlansBatch,
} from "@pcobooster/contracts/http/people-schemas";
import { PEOPLE_PAST_PLANS_BATCH_SIZE } from "@pcobooster/contracts/people";
import { chunkPersonIds } from "@pcobooster/planning-center-models/candidate-list";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryClient, QueryFunctionContext } from "@tanstack/react-query";

import { readFailureOf } from "@/lib/load-failure";
import type { LoadFailure } from "@/lib/load-failure";
import { queryKeys } from "@/lib/query-keys";
import { readQuietly } from "@/lib/read-quietly";
import { productClient } from "@/product-client";

/** Past plans hardly change, and nobody waits on what is made from them. */
const STALE_MS = 30 * 60 * 1000;
const NOBODY: ReadonlyMap<string, readonly PastPlan[]> = new Map();

/** Follows `deferredPersonIds` until everyone is read; every call finishes someone. */
const fetchPastPlans = async (
  context: QueryFunctionContext,
  personIds: readonly string[]
): Promise<PastPlansBatch["people"]> => {
  const { people, deferredPersonIds } = await callForQuery(
    context,
    productClient,
    (api) => api.people.pastPlans({ query: { personIds: [...personIds] } })
  );
  return deferredPersonIds.length === 0
    ? people
    : [...people, ...(await fetchPastPlans(context, deferredPersonIds))];
};

/** Asks only for the people no other list has read yet. */
const readPastPlans = async (
  queryClient: QueryClient,
  personIds: readonly string[],
  waitedOn: boolean,
  signal: AbortSignal
): Promise<ReadonlyMap<string, readonly PastPlan[]>> => {
  const missing = personIds.filter(
    (personId) =>
      !isQueryFresh(queryClient, queryKeys.personPastPlans(personId), STALE_MS)
  );
  await inTurn(
    chunkPersonIds(missing, PEOPLE_PAST_PLANS_BATCH_SIZE),
    async (batch) => {
      const read = {
        queryKey: queryKeys.peoplePastPlansBatch(batch),
        queryFn: async (context: QueryFunctionContext) =>
          await fetchPastPlans(context, batch),
        staleTime: STALE_MS,
      };
      const people = await (waitedOn
        ? queryClient.query({ ...read, retry: false })
        : readQuietly(queryClient, read, signal));
      for (const { personId, entries } of people) {
        queryClient.setQueryData(queryKeys.personPastPlans(personId), entries);
      }
    }
  );
  return new Map(
    personIds.flatMap((personId) => {
      const plans = queryClient.getQueryData<readonly PastPlan[]>(
        queryKeys.personPastPlans(personId)
      );
      return plans === undefined ? [] : [[personId, plans] as const];
    })
  );
};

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
      await readPastPlans(queryClient, ids, waitedOn, signal),
    enabled: enabled && ids.length > 0,
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
  });
  return { plans: query.data ?? NOBODY, failure: readFailureOf([query]) };
};
