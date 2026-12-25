/** What past plans really sang, read a batch at a time and only where it decides something. */
import type { ProductClient } from "@pcobooster/client/product-client";
import { callForQuery } from "@pcobooster/client/query";
import { PAST_SONGS_BATCH_SIZE } from "@pcobooster/contracts/http/plan-items";
import type {
  PastSongs,
  PastSongsInput,
} from "@pcobooster/contracts/http/plan-items";
import type { SongHistory } from "@pcobooster/contracts/http/songs";
import type {
  PastOrderOf,
  PastSong,
} from "@pcobooster/planning-center-models/past-songs";
import type {
  QueryClient,
  QueryFunctionContext,
  QueryKey,
} from "@tanstack/query-core";

/** By plan id. Null when a plan's order can't be read; missing until it has been. */
export type KnownOrders = ReadonlyMap<string, readonly PastSong[] | null>;

export const NO_ORDERS: KnownOrders = new Map();

type PlanToRead = PastSongsInput["plans"][number];

interface PastSongsAnswer<Result> {
  readonly result: Result;
  readonly toRead: PlanToRead[];
}

/**
 * Works `resolve` out from the orders known so far, with the ones it asked for and that aren't
 * read yet: at most one call's worth, in an order that doesn't depend on who asked first.
 */
export const resolvePastSongs = <Result>(
  histories: Iterable<Pick<SongHistory, "entries">>,
  known: KnownOrders,
  resolve: (orderOf: PastOrderOf) => Result
): PastSongsAnswer<Result> => {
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
  return {
    result,
    toRead: [...unread]
      .slice(0, PAST_SONGS_BATCH_SIZE)
      .map(([planId, serviceTypeId]) => ({ planId, serviceTypeId }))
      .toSorted((a, b) => a.planId.localeCompare(b.planId)),
  };
};

/** One batch as the app's own query. Its answer is kept with the known orders instead. */
export interface PastSongsRead {
  readonly queryKey: QueryKey;
  readonly queryFn: (context: QueryFunctionContext) => Promise<PastSongs>;
  readonly staleTime: number;
}

export interface PastSongsReads {
  readonly queryClient: QueryClient;
  readonly client: Pick<ProductClient, "run">;
  /** Where the app keeps every order read so far. */
  readonly ordersKey: QueryKey;
  readonly batchKey: QueryKey;
  /** Sends the batch, in the lane its screen needs. */
  readonly read: (batch: PastSongsRead) => Promise<PastSongs>;
}

/** Reads the plans' orders and adds them to the known ones. Answers how many it read. */
export const readPastSongs = async (
  plans: PlanToRead[],
  { queryClient, client, ordersKey, batchKey, read }: PastSongsReads
): Promise<number> => {
  const batch = await read({
    queryKey: batchKey,
    queryFn: async (context) =>
      await callForQuery(context, client, (api) =>
        api.planItems.pastSongs({ payload: { plans } })
      ),
    staleTime: 0,
  });
  queryClient.setQueryData<KnownOrders>(
    ordersKey,
    (current = NO_ORDERS) =>
      new Map([
        ...current,
        ...batch.plans.map(({ planId, songs }) => [planId, songs] as const),
      ])
  );
  return batch.plans.length;
};
