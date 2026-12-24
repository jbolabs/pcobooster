import { Schema } from "effect";

import { readBrowserStorage, writeBrowserStorage } from "@/lib/browser-storage";
import { storedJson } from "@/lib/stored-json";

export const RECENT_PEOPLE_STORAGE_KEY = "pcobooster:recent-people";
const MAX_RECENT_PEOPLE = 8;

const storedPersonIds = storedJson(Schema.mutable(Schema.Array(Schema.String)));

/** People this browser opened most recently, newest first. Only ids are kept, never names. */
export const parseRecentPeople = (stored: string | null): string[] =>
  storedPersonIds.parse(stored) ?? [];

export const readRecentPeople = (): string[] =>
  parseRecentPeople(readBrowserStorage(RECENT_PEOPLE_STORAGE_KEY));

export const rememberRecentPerson = (personId: string): void => {
  const others = readRecentPeople().filter((id) => id !== personId);
  writeBrowserStorage(
    RECENT_PEOPLE_STORAGE_KEY,
    JSON.stringify([personId, ...others].slice(0, MAX_RECENT_PEOPLE))
  );
};

/** People belong to one organization, so switching accounts starts the list over. */
export const clearRecentPeople = (): void => {
  writeBrowserStorage(RECENT_PEOPLE_STORAGE_KEY, null);
};
