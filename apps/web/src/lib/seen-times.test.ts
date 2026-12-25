import {
  removedTimeNotes,
  seenTimesOf,
  seeTimes,
  timeChangeNote,
} from "@pcobooster/planning-center-models/seen-times";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { clearAccountScopedCaches } from "@/lib/account-scoped-caches";
import { readBrowserStorage } from "@/lib/browser-storage";
import {
  parseSeenTimes,
  rememberOwnTime,
  rememberOwnTimeRemoval,
  rememberSeenTimes,
  SEEN_TIMES_STORAGE_KEY,
} from "@/lib/seen-times";

const installLocalStorageMock = () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      get length() {
        return storage.size;
      },
      key: (index: number) => [...storage.keys()][index] ?? null,
      getItem: (key: string) => storage.get(key) ?? null,
      removeItem: (key: string) => {
        storage.delete(key);
      },
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
    },
    dispatchEvent: () => true,
  });
};

const PACIFIC = "America/Los_Angeles";

const rehearsalAt = (startsAt: string): PlanTime => ({
  id: "band",
  name: "Band rehearsal",
  startsAt: new Date(startsAt),
  endsAt: null,
  timeType: "rehearsal",
  teamReminders: [],
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});
const AT_SEVEN = rehearsalAt("2026-12-25T03:00:00Z");
const AT_SIX_THIRTY = rehearsalAt("2026-12-25T02:30:00Z");

const show = (times: readonly PlanTime[], today: string) => {
  rememberSeenTimes("sunday", (known) => seeTimes(known, times, today));
};

const remembered = () => {
  const plans = parseSeenTimes(readBrowserStorage(SEEN_TIMES_STORAGE_KEY));
  const times = seenTimesOf(plans, "sunday") ?? {};
  return {
    band: timeChangeNote(times.band, PACIFIC),
    removed: removedTimeNotes(times, PACIFIC).map(({ text }) => text),
  };
};

describe("times this browser has shown", () => {
  beforeEach(() => {
    installLocalStorageMock();
  });

  it("remembers what moved and what was removed", () => {
    show([AT_SEVEN], "2026-12-22");
    show([AT_SIX_THIRTY], "2026-12-23");
    const moved = remembered();
    show([], "2026-12-24");

    expect([moved, remembered()]).toStrictEqual([
      { band: "Moved from 7:00 PM", removed: [] },
      { band: null, removed: ["Band rehearsal on Thu, Dec 24 was removed"] },
    ]);
  });

  it("marks nothing the person changed, nor anything after signing out", () => {
    show([AT_SEVEN], "2026-12-22");
    rememberOwnTime("sunday", AT_SIX_THIRTY);
    show([AT_SIX_THIRTY], "2026-12-23");
    const moved = remembered();
    rememberOwnTimeRemoval("sunday", "band");
    show([], "2026-12-23");
    const removed = remembered();
    show([AT_SEVEN], "2026-12-23");
    clearAccountScopedCaches();
    show([AT_SIX_THIRTY], "2026-12-23");

    expect([moved, removed, remembered()]).toStrictEqual([
      { band: null, removed: [] },
      { band: null, removed: [] },
      { band: null, removed: [] },
    ]);
  });
});
