/** The plans several people were on in the past year, read in batches and kept for each person. */
import type { ProductClient } from "@pcobooster/client/product-client";
import { callForQuery, isQueryFresh } from "@pcobooster/client/query";
import { inTurn } from "@pcobooster/client/quiet-reads";
import type {
  PastPlan,
  PastPlansBatch,
} from "@pcobooster/contracts/http/people-schemas";
import { PEOPLE_PAST_PLANS_BATCH_SIZE } from "@pcobooster/contracts/people";
import { chunkPersonIds } from "@pcobooster/planning-center-models/candidate-list";
import type {
  QueryClient,
  QueryFunctionContext,
  QueryKey,
} from "@tanstack/query-core";

/** Past plans hardly change, and nobody waits on what is made from them. */
export const PAST_PLANS_STALE_TIME_MS = 30 * 60 * 1000;

/** By person id. Someone missing hasn't been read, which says nothing about them. */
export type PeoplePastPlans = ReadonlyMap<string, readonly PastPlan[]>;

type PastPlansClient = Pick<ProductClient, "run">;

/** One batch as the app's own cached query. */
export interface PastPlansRead {
  readonly queryKey: QueryKey;
  readonly queryFn: (
    context: QueryFunctionContext
  ) => Promise<PastPlansBatch["people"]>;
  readonly staleTime: number;
}

export interface PastPlansReads {
  readonly queryClient: QueryClient;
  readonly client: PastPlansClient;
  /** Where the app keeps one person's plans, and one batch while it is read. */
  readonly personKey: (personId: string) => QueryKey;
  readonly batchKey: (personIds: readonly string[]) => QueryKey;
  /** Sends one batch, in the lane its screen needs. */
  readonly read: (batch: PastPlansRead) => Promise<PastPlansBatch["people"]>;
}

/** Follows `deferredPersonIds` until everyone is read; every call finishes someone. */
const fetchPastPlans = async (
  context: QueryFunctionContext,
  client: PastPlansClient,
  personIds: readonly string[]
): Promise<PastPlansBatch["people"]> => {
  const { people, deferredPersonIds } = await callForQuery(
    context,
    client,
    (api) => api.people.pastPlans({ query: { personIds: [...personIds] } })
  );
  return deferredPersonIds.length === 0
    ? people
    : [
        ...people,
        ...(await fetchPastPlans(context, client, deferredPersonIds)),
      ];
};

/** Asks only for the people no other list has read yet. */
export const readPeoplePastPlans = async (
  personIds: readonly string[],
  { queryClient, client, personKey, batchKey, read }: PastPlansReads
): Promise<PeoplePastPlans> => {
  const missing = personIds.filter(
    (personId) =>
      !isQueryFresh(queryClient, personKey(personId), PAST_PLANS_STALE_TIME_MS)
  );
  await inTurn(
    chunkPersonIds(missing, PEOPLE_PAST_PLANS_BATCH_SIZE),
    async (batch) => {
      const people = await read({
        queryKey: batchKey(batch),
        queryFn: async (context) =>
          await fetchPastPlans(context, client, batch),
        staleTime: PAST_PLANS_STALE_TIME_MS,
      });
      for (const { personId, entries } of people) {
        queryClient.setQueryData(personKey(personId), entries);
      }
    }
  );
  return new Map(
    personIds.flatMap((personId) => {
      const plans = queryClient.getQueryData<readonly PastPlan[]>(
        personKey(personId)
      );
      return plans === undefined ? [] : [[personId, plans] as const];
    })
  );
};
