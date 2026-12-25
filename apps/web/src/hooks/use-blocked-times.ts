import { callForQuery } from "@pcobooster/client/query";
import type { BlockedTimesBatch } from "@pcobooster/contracts/http/people-schemas";
import { PEOPLE_BLOCKED_TIMES_BATCH_SIZE } from "@pcobooster/contracts/people";
import type { BlockedTime } from "@pcobooster/planning-center-models/blocked-times";
import { chunkPersonIds } from "@pcobooster/planning-center-models/candidate-list";
import type { QueryClient, QueryFunctionContext } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { inTurn, readQuietly } from "@/lib/read-quietly";
import { productClient } from "@/product-client";

const BLOCKED_TIMES_STALE_TIME_MS = 5 * 60 * 1000;

interface BlockedTimesWindow {
  readonly from: string;
  readonly to: string;
}

/** Follows `deferredPersonIds` until everyone is read. Every call finishes someone. */
const fetchBlockedTimes = async (
  personIds: readonly string[],
  window: BlockedTimesWindow,
  context: QueryFunctionContext
): Promise<BlockedTimesBatch["people"]> => {
  const { people, deferredPersonIds } = await callForQuery(
    context,
    productClient,
    (api) =>
      api.people.blockedTimes({
        query: { personIds: [...personIds], ...window },
      })
  );
  return deferredPersonIds.length === 0
    ? people
    : [
        ...people,
        ...(await fetchBlockedTimes(deferredPersonIds, window, context)),
      ];
};

/** When each person is blocked out in the window, read behind everything on screen. */
export const readBlockedTimes = async (
  queryClient: QueryClient,
  personIds: readonly string[],
  window: BlockedTimesWindow,
  signal: AbortSignal
): Promise<ReadonlyMap<string, readonly BlockedTime[]>> => {
  const batches = await inTurn(
    chunkPersonIds(personIds, PEOPLE_BLOCKED_TIMES_BATCH_SIZE),
    async (batch) =>
      await readQuietly(
        queryClient,
        {
          queryKey: queryKeys.blockedTimes(window, batch),
          queryFn: async (context) =>
            await fetchBlockedTimes(batch, window, context),
          staleTime: BLOCKED_TIMES_STALE_TIME_MS,
        },
        signal
      )
  );
  return new Map(
    batches.flat().map(({ personId, blocked }) => [personId, blocked])
  );
};
