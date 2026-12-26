import {
  NO_ORDERS,
  readPastSongs,
  resolvePastSongs,
} from "@pcobooster/client/past-songs";
import type { KnownOrders } from "@pcobooster/client/past-songs";
import {
  readRetryDelay,
  retryTransientReadFailure,
} from "@pcobooster/client/query";
import { createQuietReads } from "@pcobooster/client/quiet-reads";
import type { SongHistory } from "@pcobooster/contracts/http/songs";
import type { PastOrderOf } from "@pcobooster/planning-center-models/past-songs";
import { skipToken, useQueryClient } from "@tanstack/react-query";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";

interface SettledByPastSongs<Result> {
  readonly result: Result;
  /** Every order it asked for is read, or can't be. */
  readonly isSettled: boolean;
}

/**
 * Works `resolve` out from what past plans really sang, reading the orders it asks for behind
 * everything on screen and running it again. None of the keys names a procedure, so the orders are
 * never saved to the phone.
 */
export const usePastSongs = <Result>(
  histories: Iterable<Pick<SongHistory, "entries">>,
  resolve: (orderOf: PastOrderOf) => Result
): SettledByPastSongs<Result> => {
  const { client, scheduler, scope } = useProductClient();
  const cache = useQueryClient();
  const ordersKey = [scope, "plan.pastOrders"];
  const { data: known = NO_ORDERS } = useVisibleQuery<KnownOrders>({
    queryKey: ordersKey,
    queryFn: skipToken,
    staleTime: Infinity,
  });
  const { result, toRead } = resolvePastSongs(histories, known, resolve);
  const planIds = toRead.map(({ planId }) => planId);
  const { isError } = useVisibleQuery({
    queryKey: [scope, "plan.pastOrdersRound", ...planIds],
    queryFn: async ({ signal }) => {
      const { readQuietly } = createQuietReads(scheduler);
      return await readPastSongs(toRead, {
        queryClient: cache,
        client,
        ordersKey,
        batchKey: [scope, "plan.pastOrdersBatch", ...planIds],
        read: async (batch) => await readQuietly(cache, batch, signal),
      });
    },
    enabled: toRead.length > 0,
    retry: retryTransientReadFailure,
    retryDelay: readRetryDelay,
  });
  return {
    result,
    isSettled: toRead.length === 0 || isError,
  };
};
