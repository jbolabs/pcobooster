import { writeEvictingOldest } from "@/lib/saved-answer-cache";

const STORAGE_CHANGE_EVENT = "pcobooster:storage-change";
const memoryFallback = new Map<string, string | null>();

export const readBrowserStorage = (key: string): string | null => {
  if (typeof window === "undefined") {
    return null;
  }
  if (memoryFallback.has(key)) {
    return memoryFallback.get(key) ?? null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

/**
 * Saves what the person wrote or chose. It outranks saved API answers: when storage is full, the
 * oldest of those make room.
 */
export const writeBrowserStorage = (
  key: string,
  value: string | null
): void => {
  if (typeof window === "undefined") {
    return;
  }
  let saved = true;
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      saved = writeEvictingOldest(window.localStorage, key, value);
    }
  } catch {
    saved = false;
  }
  if (saved) {
    memoryFallback.delete(key);
  } else {
    // Keep preferences usable for this session when browser storage is blocked.
    memoryFallback.set(key, value);
  }
  window.dispatchEvent(new Event(STORAGE_CHANGE_EVENT));
};

export const subscribeBrowserStorage = (onChange: () => void): (() => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(STORAGE_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(STORAGE_CHANGE_EVENT, onChange);
  };
};
