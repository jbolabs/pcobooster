/** Reads for details that are nice to know, sent only while nobody waits on anything else. */
import { failureStatus } from "@pcobooster/client/product-client";
import { speculativeQuery } from "@pcobooster/client/query";
import type {
  QueryClient,
  QueryFunctionContext,
  QueryKey,
} from "@tanstack/react-query";

import { isQueryFresh } from "@/lib/intent-prefetch";
import { requestScheduler } from "@/lib/request-priority";

const FORBIDDEN_STATUS = 403;
const NOT_FOUND_STATUS = 404;

interface ReadOptions<Data> {
  queryKey: QueryKey;
  queryFn: (context: QueryFunctionContext) => Promise<Data>;
  staleTime: number;
}

/**
 * Reads in the speculative lane, sharing the cache with the screens that show them. Nothing
 * observes the reads themselves, so they stay behind what the user is waiting on. A held-back
 * read fails, and the query that needs it tries again once Planning Center's window has passed.
 * They take one turn together, so pass only a few small ones.
 */
export const readAllQuietly = async <Data>(
  queryClient: QueryClient,
  options: readonly ReadOptions<Data>[],
  signal: AbortSignal
): Promise<Data[]> => {
  const readAll = async () =>
    await Promise.all(
      options.map(
        async (read) =>
          await queryClient.query(speculativeQuery({ ...read, retry: false }))
      )
    );
  if (
    options.every(({ queryKey, staleTime }) =>
      isQueryFresh(queryClient, queryKey, staleTime)
    )
  ) {
    return await readAll();
  }
  // The scheduler swallows failures and drops the task once the page is left.
  const started: Promise<Data[]>[] = [];
  await requestScheduler.runSpeculative(async () => {
    const reads = readAll();
    started.push(reads);
    await reads;
  }, signal);
  const [reads] = started;
  if (reads === undefined) {
    signal.throwIfAborted();
    throw new Error("The read was dropped before its turn.");
  }
  return await reads;
};

/** One read in the speculative lane; see `readAllQuietly`. */
export const readQuietly = async <Data>(
  queryClient: QueryClient,
  options: ReadOptions<Data>,
  signal: AbortSignal
): Promise<Data> => {
  const [data] = await readAllQuietly(queryClient, [options], signal);
  return data;
};

/** Each result in turn, so one page's checks never fan out. */
export const inTurn = async <Item, Result>(
  [first, ...rest]: readonly Item[],
  read: (item: Item) => Promise<Result>
): Promise<Result[]> =>
  first === undefined ? [] : [await read(first), ...(await inTurn(rest, read))];

/** A service type the person can't open has nothing to say; every other failure is one. */
export const orNoAccess = async <Data>(
  read: Promise<Data>
): Promise<Data | undefined> => {
  try {
    return await read;
  } catch (error) {
    const status = error instanceof Error ? failureStatus(error) : undefined;
    if (status === FORBIDDEN_STATUS || status === NOT_FOUND_STATUS) {
      return undefined;
    }
    throw error;
  }
};
