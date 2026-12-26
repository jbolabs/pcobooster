import {
  NO_ORDERS,
  readPastSongs,
  resolvePastSongs,
} from "@pcobooster/client/past-songs";
import type { KnownOrders } from "@pcobooster/client/past-songs";
import type { SongHistory } from "@pcobooster/contracts/http/songs";
import type { PastOrderOf } from "@pcobooster/planning-center-models/past-songs";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";

import { readFailureOf } from "@/lib/load-failure";
import type { LoadFailure } from "@/lib/load-failure";
import { queryKeys } from "@/lib/query-keys";
import { readQuietly } from "@/lib/read-quietly";
import { productClient } from "@/product-client";

interface SettledByPastSongs<Result> {
  readonly result: Result;
  /** Every order it asked for is read, or can't be. */
  readonly isSettled: boolean;
  readonly failure: LoadFailure | null;
}

/**
 * Works `resolve` out from what past plans really sang. Each past order it asks for and that isn't
 * read yet is read next, and then it runs again, so only the ones that decide something are ever
 * read. Behind everything on screen, unless someone is waiting on it.
 */
export const usePastSongs = <Result>(
  histories: Iterable<Pick<SongHistory, "entries">>,
  resolve: (orderOf: PastOrderOf) => Result,
  { waitedOn = false }: { waitedOn?: boolean } = {}
): SettledByPastSongs<Result> => {
  const queryClient = useQueryClient();
  const { data: known = NO_ORDERS } = useQuery<KnownOrders>({
    queryKey: queryKeys.pastSongs(),
    queryFn: skipToken,
    staleTime: Infinity,
  });
  const { result, toRead } = resolvePastSongs(histories, known, resolve);
  const planIds = toRead.map(({ planId }) => planId);
  const query = useQuery({
    queryKey: queryKeys.pastSongsRound(planIds),
    queryFn: async ({ signal }) =>
      await readPastSongs(toRead, {
        queryClient,
        client: productClient,
        ordersKey: queryKeys.pastSongs(),
        batchKey: queryKeys.pastSongsBatch(planIds),
        read: async (batch) =>
          await (waitedOn
            ? queryClient.query({ ...batch, retry: false })
            : readQuietly(queryClient, batch, signal)),
      }),
    enabled: toRead.length > 0,
  });
  const failure = toRead.length === 0 ? null : readFailureOf([query]);
  return {
    result,
    isSettled: toRead.length === 0 || failure !== null,
    failure,
  };
};
