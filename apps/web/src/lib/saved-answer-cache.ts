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

/** Writes the answer, dropping the oldest saved ones when the browser's storage is full. */
const writeEvictingOldest = (
  storage: Storage,
  key: string,
  value: string
): void => {
  if (trySetItem(storage, key, value)) {
    return;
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
      return;
    }
  }
};

export interface SavedAnswerCache<Data> {
  /** The saved answer, or `undefined` when there is none or it no longer decodes. */
  readonly read: (id: string) => SavedAnswer<Data> | undefined;
  readonly write: (id: string, data: Data) => void;
  readonly clear: () => void;
}

/**
 * API answers one kind of screen keeps in the browser, so it opens with the last answer while a
 * fresh one loads. Raise the version in `name` when saved data should be dropped.
 */
export const createSavedAnswerCache = <Data, Encoded>(
  name: string,
  schema: Schema.Codec<Data, Encoded>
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
      }
    },
    clear: () => {
      removeStoredKeys(prefix);
    },
  };
};

/** Forgets every answer saved through `createSavedAnswerCache`. */
export const clearSavedAnswers = (): void => {
  removeStoredKeys(KEY_PREFIX);
};
