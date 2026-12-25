import { fetchBlockedTimes } from "@pcobooster/client/blocked-times";
import type { BlockedTimesWindow } from "@pcobooster/client/blocked-times";
import { inTurn } from "@pcobooster/client/quiet-reads";
import { PEOPLE_BLOCKED_TIMES_BATCH_SIZE } from "@pcobooster/contracts/people";
import type { BlockedTime } from "@pcobooster/planning-center-models/blocked-times";
import { chunkPersonIds } from "@pcobooster/planning-center-models/candidate-list";
import type { QueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { readQuietly } from "@/lib/read-quietly";
import { productClient } from "@/product-client";

const BLOCKED_TIMES_STALE_TIME_MS = 5 * 60 * 1000;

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
            await fetchBlockedTimes(context, productClient, batch, window),
          staleTime: BLOCKED_TIMES_STALE_TIME_MS,
        },
        signal
      )
  );
  return new Map(
    batches.flat().map(({ personId, blocked }) => [personId, blocked])
  );
};
