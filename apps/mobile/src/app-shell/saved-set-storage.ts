/**
 * Sets saved for offline use, on disk beside the account's cached reads. The ordinary cache is
 * dropped after a week or when the app updates; a saved set must outlive both, so its reads have a
 * copy of their own that joins the cache as it is restored. The copy's key belongs to the same
 * account, so forgetting the account removes it too.
 */
import { dehydrate } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import type {
  PersistedClient,
  Persister,
} from "@tanstack/react-query-persist-client";
import { createContext, useContext } from "react";

import { keptForSavedSets } from "../features/practice/saved-sets";
import type { CacheStorage } from "./cache-storage";
import {
  deserializeQueryCache,
  QUERY_CACHE_MAX_AGE_MS,
  serializeQueryCache,
} from "./query-persistence";

export const savedSetsKey = (cacheKey: string): string => `${cacheKey}|saved`;

interface Restoring {
  readonly buster: string;
  readonly now: number;
}

/**
 * The cache to restore: what the ordinary cache holds if it is still usable, with any saved read
 * it lacks or holds an older copy of.
 */
export const withSavedReads = (
  cached: PersistedClient | undefined,
  saved: PersistedClient | undefined,
  { buster, now }: Restoring
): PersistedClient | undefined => {
  if (saved === undefined) {
    return cached;
  }
  const usable =
    cached !== undefined &&
    cached.buster === buster &&
    now - cached.timestamp <= QUERY_CACHE_MAX_AGE_MS;
  const queries = new Map(
    (usable ? cached.clientState.queries : []).map((query) => [
      query.queryHash,
      query,
    ])
  );
  for (const query of saved.clientState.queries) {
    const current = queries.get(query.queryHash);
    if (
      current === undefined ||
      current.state.dataUpdatedAt < query.state.dataUpdatedAt
    ) {
      queries.set(query.queryHash, query);
    }
  }
  return {
    buster,
    timestamp: usable ? cached.timestamp : now,
    clientState: { mutations: [], queries: [...queries.values()] },
  };
};

const readSaved = async (
  storage: CacheStorage,
  key: string
): Promise<PersistedClient | undefined> => {
  const text = await storage.getItem(key);
  if (text === null) {
    return undefined;
  }
  try {
    return deserializeQueryCache(text);
  } catch {
    // Unreadable: the sets have to be saved again.
    await storage.removeItem(key);
    return undefined;
  }
};

/** `persister`, restoring the saved sets along with the ordinary cache. */
export const restoringSavedSets = (
  persister: Persister,
  storage: CacheStorage,
  key: string,
  restoring: () => Restoring
): Persister => ({
  ...persister,
  restoreClient: async () => {
    const [cached, saved] = await Promise.all([
      persister.restoreClient(),
      readSaved(storage, key),
    ]);
    return withSavedReads(cached, saved, restoring());
  },
});

/** Writes the reads the account's saved sets need. */
export const persistSavedSets = async (
  cache: QueryClient,
  scope: string,
  storage: CacheStorage,
  key: string,
  { buster, now }: Restoring
): Promise<void> => {
  const keeps = keptForSavedSets(cache, scope);
  await storage.setItem(
    key,
    serializeQueryCache({
      buster,
      timestamp: now,
      clientState: dehydrate(cache, {
        shouldDehydrateMutation: () => false,
        shouldDehydrateQuery: (query) =>
          query.state.status === "success" && keeps(query.queryKey),
      }),
    })
  );
};

const inMemoryOnly = async (): Promise<void> => {
  await Promise.resolve();
};

/** Writes the account's saved sets to disk; the demo and fixtures keep theirs in memory. */
export const PersistSavedSetsContext =
  createContext<() => Promise<void>>(inMemoryOnly);

export const usePersistSavedSets = () => useContext(PersistSavedSetsContext);
