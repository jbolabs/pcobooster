import {
  knowOwnTime,
  knowOwnTimeRemoval,
  seenTimePlansSchema,
  seenTimesOf,
  withSeenTimes,
} from "@pcobooster/planning-center-models/seen-times";
import type {
  SeenTimePlans,
  SeenTimes,
} from "@pcobooster/planning-center-models/seen-times";
import type { PlanTime } from "@pcobooster/planning-center-models/types";

import { readBrowserStorage, writeBrowserStorage } from "@/lib/browser-storage";
import { storedJson } from "@/lib/stored-json";

export const SEEN_TIMES_STORAGE_KEY = "pcobooster:seen-times";

const storedSeenTimes = storedJson(seenTimePlansSchema);

export const parseSeenTimes = (stored: string | null): SeenTimePlans =>
  storedSeenTimes.parse(stored) ?? [];

/** Remembers a plan's times as `look` sees them, given what was known. */
export const rememberSeenTimes = (
  planId: string,
  look: (known: SeenTimes | undefined) => SeenTimes | undefined
): void => {
  // Read when it is needed, not from a render: before hydration ends, one sees no storage.
  const plans = parseSeenTimes(readBrowserStorage(SEEN_TIMES_STORAGE_KEY));
  const seen = look(seenTimesOf(plans, planId));
  const next = seen === undefined ? plans : withSeenTimes(plans, planId, seen);
  // Most looks have nothing new to save.
  const saved = next === plans ? undefined : storedSeenTimes.stringify(next);
  if (saved !== undefined) {
    writeBrowserStorage(SEEN_TIMES_STORAGE_KEY, saved);
  }
};

/** Remembers a time the person added or changed themselves, so it isn't marked as news to them. */
export const rememberOwnTime = (planId: string, time: PlanTime): void => {
  rememberSeenTimes(planId, (known) => known && knowOwnTime(known, time));
};

export const rememberOwnTimeRemoval = (
  planId: string,
  timeId: string
): void => {
  rememberSeenTimes(
    planId,
    (known) => known && knowOwnTimeRemoval(known, timeId)
  );
};

export const clearSeenTimes = (): void => {
  writeBrowserStorage(SEEN_TIMES_STORAGE_KEY, null);
};
