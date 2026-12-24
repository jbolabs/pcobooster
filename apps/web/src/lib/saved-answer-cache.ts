import type { Schema } from "effect";

import { presentationCacheKey } from "@/lib/presentation-cache";
import { savedAnswer } from "@/lib/stored-json";
import type { SavedAnswer } from "@/lib/stored-json";

/** Every key written here starts with this, so they can be cleared or evicted together. */
const KEY_PREFIX = "pcobooster:saved:";

const SAVED_AT_PATTERN = /^\{"savedAt":(?<savedAt>\d+)/u;

const browserStorage = (): Storage | undefined => {
  try {
    return globalThis.window?.localStorage;
  } catch {
    // Reading `localStorage` itself throws when the browser blocks storage.
    return undefined;
  }
};

const keysStartingWith = (storage: Storage, prefix: string): string[] =>
  Array.from({ length: storage.length }, (_, index) =>
    storage.key(index)
  ).flatMap((key) => (key?.startsWith(prefix) === true ? [key] : []));

/** Removes every stored key that starts with `prefix`. */
export const removeStoredKeys = (prefix: string): void => {
  const storage = browserStorage();
  if (storage === undefined) {
    return;
  }
  try {
    for (const key of keysStartingWith(storage, prefix)) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage failures; live queries still read Planning Center.
  }
};

const savedAtOf = (storage: Storage, key: string): number =>
  Number(
    SAVED_AT_PATTERN.exec(storage.getItem(key) ?? "")?.groups?.savedAt ?? 0
  );

const trySetItem = (storage: Storage, key: string, value: string): boolean => {
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

/**
 * Writes a value, dropping the oldest saved answers when the browser's storage is full. False
 * when it still doesn't fit.
 */
export const writeEvictingOldest = (
  storage: Storage,
  key: string,
  value: string
): boolean => {
  if (trySetItem(storage, key, value)) {
    return true;
  }
  const oldestFirst = keysStartingWith(storage, KEY_PREFIX)
    .flatMap((candidate) =>
      candidate === key
        ? []
        : [{ candidate, savedAt: savedAtOf(storage, candidate) }]
    )
    .toSorted((a, b) => a.savedAt - b.savedAt);
  for (const { candidate } of oldestFirst) {
    storage.removeItem(candidate);
    if (trySetItem(storage, key, value)) {
      return true;
    }
  }
  return false;
};

/** Drops the oldest answers under `prefix` past the newest `limit`. */
const keepNewest = (storage: Storage, prefix: string, limit: number): void => {
  const keys = keysStartingWith(storage, prefix);
  if (keys.length <= limit) {
    return;
  }
  const newestFirst = keys
    .map((key) => ({ key, savedAt: savedAtOf(storage, key) }))
    .toSorted((a, b) => b.savedAt - a.savedAt);
  for (const { key } of newestFirst.slice(limit)) {
    storage.removeItem(key);
  }
};

export interface SavedAnswerCache<Data> {
  /** The saved answer, or `undefined` when there is none or it no longer decodes. */
  readonly read: (id: string) => SavedAnswer<Data> | undefined;
  readonly write: (id: string, data: Data) => void;
  /** Forgets every answer, or only those whose id starts with `idPrefix`. */
  readonly clear: (idPrefix?: string) => void;
}

/**
 * API answers one kind of screen keeps in the browser, so it opens with the last answer while a
 * fresh one loads. Raise the version in `name` when saved data should be dropped. `limit` keeps
 * only the newest answers, for screens with one answer for each of many songs or people.
 */
export const createSavedAnswerCache = <Data, Encoded>(
  name: string,
  schema: Schema.Codec<Data, Encoded>,
  { limit }: { readonly limit?: number } = {}
): SavedAnswerCache<Data> => {
  const prefix = `${KEY_PREFIX}${name}:`;
  const payload = savedAnswer(schema);
  const keyOf = (id: string) =>
    presentationCacheKey(`${prefix}${encodeURIComponent(id)}`);
  return {
    read: (id) => {
      const storage = browserStorage();
      return payload.parse(storage?.getItem(keyOf(id)) ?? null);
    },
    write: (id, data) => {
      const storage = browserStorage();
      const saved = payload.stringify({ savedAt: Date.now(), data });
      if (storage !== undefined && saved !== undefined) {
        writeEvictingOldest(storage, keyOf(id), saved);
        if (limit !== undefined) {
          keepNewest(storage, prefix, limit);
        }
      }
    },
    clear: (idPrefix = "") => {
      removeStoredKeys(`${prefix}${encodeURIComponent(idPrefix)}`);
    },
  };
};

/** Forgets every answer saved through `createSavedAnswerCache`. */
export const clearSavedAnswers = (): void => {
  removeStoredKeys(KEY_PREFIX);
};
