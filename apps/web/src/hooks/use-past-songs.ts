import { callForQuery } from "@pcobooster/client/query";
import { PAST_SONGS_BATCH_SIZE } from "@pcobooster/contracts/http/plan-items";
import type { PastSongs } from "@pcobooster/contracts/http/plan-items";
import type { SongHistory } from "@pcobooster/contracts/http/songs";
import type {
  PastOrderOf,
  PastSong,
} from "@pcobooster/planning-center-models/past-songs";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";

import { readFailureOf } from "@/lib/load-failure";
import type { LoadFailure } from "@/lib/load-failure";
import { queryKeys } from "@/lib/query-keys";
import { readQuietly } from "@/lib/read-quietly";
import { productClient } from "@/product-client";

type KnownOrders = ReadonlyMap<string, readonly PastSong[] | null>;

const NONE: KnownOrders = new Map();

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
  const { data: known = NONE } = useQuery<KnownOrders>({
    queryKey: queryKeys.pastSongs(),
    queryFn: skipToken,
    staleTime: Infinity,
  });
  const serviceTypes = new Map(
    [...histories].flatMap(({ entries }) =>
      entries.map(({ planId, serviceTypeId }) => [planId, serviceTypeId])
    )
  );
  const unread = new Map<string, string>();
  const result = resolve((planId) => {
    const order = known.get(planId);
    const serviceTypeId = serviceTypes.get(planId) ?? null;
    if (order === undefined && serviceTypeId !== null) {
      unread.set(planId, serviceTypeId);
    }
    return serviceTypeId === null ? null : order;
  });
  const plans = [...unread]
    .slice(0, PAST_SONGS_BATCH_SIZE)
    .map(([planId, serviceTypeId]) => ({ planId, serviceTypeId }))
    .toSorted((a, b) => a.planId.localeCompare(b.planId));
  const planIds = plans.map(({ planId }) => planId);
  const query = useQuery({
    queryKey: queryKeys.pastSongsRound(planIds),
    queryFn: async ({ signal }) => {
      const read = {
        queryKey: queryKeys.pastSongsBatch(planIds),
        queryFn: async (context: QueryFunctionContext): Promise<PastSongs> =>
          await callForQuery(context, productClient, (api) =>
            api.planItems.pastSongs({ payload: { plans } })
          ),
        staleTime: 0,
      };
      const batch = await (waitedOn
        ? queryClient.query({ ...read, retry: false })
        : readQuietly(queryClient, read, signal));
      queryClient.setQueryData<KnownOrders>(
        queryKeys.pastSongs(),
        (current = NONE) =>
          new Map([
            ...current,
            ...batch.plans.map(({ planId, songs }) => [planId, songs] as const),
          ])
      );
      return batch.plans.length;
    },
    enabled: plans.length > 0,
  });
  const failure = plans.length === 0 ? null : readFailureOf([query]);
  return {
    result,
    isSettled: plans.length === 0 || failure !== null,
    failure,
  };
};
