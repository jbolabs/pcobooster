/** Reads for details that are nice to know, sent only while nobody waits on anything else. */
import { failureStatus } from "@pcobooster/client/product-client";
import { isQueryFresh, speculativeQuery } from "@pcobooster/client/query";
import type { RequestScheduler } from "@pcobooster/client/request-scheduler";
import type {
  QueryClient,
  QueryExecuteOptions,
  QueryKey,
} from "@tanstack/query-core";

const FORBIDDEN_STATUS = 403;
const NOT_FOUND_STATUS = 404;

type ReadOptions<Data, Key extends QueryKey> = Pick<
  QueryExecuteOptions<Data, Error, Data, Data, Key>,
  "queryFn" | "queryKey" | "staleTime"
>;

export interface QuietReads {
  /**
   * Reads in the speculative lane, sharing the cache with the screens that show them. Nothing
   * observes the reads themselves, so they stay behind what the user is waiting on. A held-back
   * read fails, and the query that needs it tries again once Planning Center's window has passed.
   * They take one turn together, so pass only a few small ones.
   */
  readonly readAllQuietly: <Data, Key extends QueryKey>(
    queryClient: QueryClient,
    options: readonly ReadOptions<Data, Key>[],
    signal: AbortSignal
  ) => Promise<Data[]>;
  /** One read in the speculative lane; see `readAllQuietly`. */
  readonly readQuietly: <Data, Key extends QueryKey>(
    queryClient: QueryClient,
    options: ReadOptions<Data, Key>,
    signal: AbortSignal
  ) => Promise<Data>;
}

export const createQuietReads = (
  scheduler: Pick<RequestScheduler, "runSpeculative">
): QuietReads => {
  const readAllQuietly: QuietReads["readAllQuietly"] = async <
    Data,
    Key extends QueryKey,
  >(
    queryClient: QueryClient,
    options: readonly ReadOptions<Data, Key>[],
    signal: AbortSignal
  ) => {
    const readAll = async () =>
      await Promise.all(
        options.map(
          async (read) =>
            await queryClient.query(speculativeQuery({ ...read, retry: false }))
        )
      );
    if (
      options.every(({ queryKey, staleTime }) =>
        // A rule instead of a number is NaN, which is never fresh: the read takes its turn.
        isQueryFresh(queryClient, queryKey, Number(staleTime))
      )
    ) {
      return await readAll();
    }
    // The scheduler swallows failures and drops the task once the page is left.
    const started: Promise<Data[]>[] = [];
    await scheduler.runSpeculative(async () => {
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
  return {
    readAllQuietly,
    readQuietly: async (queryClient, options, signal) => {
      const [data] = await readAllQuietly(queryClient, [options], signal);
      return data;
    },
  };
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
