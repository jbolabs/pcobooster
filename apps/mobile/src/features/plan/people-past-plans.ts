/** The plans several people were on in the past year, read behind everything on screen. */
import {
  PAST_PLANS_STALE_TIME_MS,
  readPeoplePastPlans,
} from "@pcobooster/client/people-past-plans";
import {
  readRetryDelay,
  retryTransientReadFailure,
} from "@pcobooster/client/query";
import { createQuietReads } from "@pcobooster/client/quiet-reads";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import type { ProductClientContextValue } from "../../app-shell/queries";

/** None of these keys names a procedure, so who was on which plan is never saved to the phone. */
export const peoplePastPlansQuery = (
  context: ProductClientContextValue,
  cache: QueryClient,
  personIds: readonly string[]
) =>
  queryOptions({
    queryKey: [context.scope, "plan.pastPlans", personIds] as const,
    queryFn: async ({ signal }) => {
      const { readQuietly } = createQuietReads(context.scheduler);
      return await readPeoplePastPlans(personIds, {
        queryClient: cache,
        client: context.client,
        personKey: (personId) => [
          context.scope,
          "plan.personPastPlans",
          personId,
        ],
        batchKey: (batch) => [context.scope, "plan.pastPlansBatch", ...batch],
        read: async (batch) => await readQuietly(cache, batch, signal),
      });
    },
    staleTime: PAST_PLANS_STALE_TIME_MS,
    retry: retryTransientReadFailure,
    retryDelay: readRetryDelay,
    placeholderData: keepPreviousData,
  });
