import { songChangeNote } from "@pcobooster/planning-center-models/seen-songs";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { clearAccountScopedCaches } from "@/lib/account-scoped-caches";
import { readBrowserStorage } from "@/lib/browser-storage";
import {
  forgetOwnRemoval,
  parseSeenPlans,
  rememberOwnChange,
  rememberOwnRemoval,
  rememberSeenSongs,
  SEEN_SONGS_STORAGE_KEY,
} from "@/lib/seen-songs";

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

const songIn = (startingKey: string): PlanItem => ({
  id: "item",
  title: "Grace",
  itemType: "song",
  sequence: 1,
  servicePosition: "during",
  length: null,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: {
    id: "grace",
    title: "Grace",
    author: "",
    themes: "",
    lastScheduledAt: null,
  },
  arrangement: null,
  key: { id: "key", name: "", startingKey, endingKey: startingKey },
  layout: null,
});

const remembered = () =>
  parseSeenPlans(readBrowserStorage(SEEN_SONGS_STORAGE_KEY)).map(
    ({ planId, songs }) =>
      `${planId}: ${songs.grace?.key ?? "none"}, ${songChangeNote(songs.grace) ?? "same"}`
  );

describe("songs this browser has shown", () => {
  beforeEach(() => {
    installLocalStorageMock();
  });

  it("remembers each plan’s songs and what changed since", () => {
    rememberSeenSongs("sunday", [songIn("G")], "2026-01-06");
    rememberSeenSongs("next", [songIn("D")], "2026-01-06");
    rememberSeenSongs("sunday", [songIn("A")], "2026-01-09");

    expect(remembered()).toStrictEqual([
      "sunday: A, Now in A, was G",
      "next: D, same",
    ]);
  });

  it("marks nothing for a change the person made", () => {
    rememberSeenSongs("sunday", [songIn("G")], "2026-01-06");
    rememberOwnChange("sunday", [songIn("G")], [songIn("A")]);
    rememberSeenSongs("sunday", [songIn("A")], "2026-01-09");

    expect(remembered()).toStrictEqual(["sunday: A, same"]);
  });

  it("reports a refused removal’s song like any other again", () => {
    rememberSeenSongs("sunday", [songIn("G")], "2026-01-06");
    rememberOwnRemoval("sunday", [songIn("G")], "item");
    // Read before the removal is answered, so the plan still lists it.
    rememberSeenSongs("sunday", [songIn("G")], "2026-01-06");
    forgetOwnRemoval("sunday", [songIn("G")], "item");
    rememberSeenSongs("sunday", [songIn("A")], "2026-01-09");

    expect(remembered()).toStrictEqual(["sunday: A, Now in A, was G"]);
  });

  it("doesn’t take a change for the first look at a plan", () => {
    rememberOwnChange("sunday", [], [songIn("G")]);
    rememberSeenSongs("sunday", [songIn("A")], "2026-01-09");

    expect(remembered()).toStrictEqual(["sunday: A, same"]);
  });

  it("starts over when the person signs out", () => {
    rememberSeenSongs("sunday", [songIn("G")], "2026-01-06");
    clearAccountScopedCaches();
    rememberSeenSongs("sunday", [songIn("A")], "2026-01-09");

    expect(remembered()).toStrictEqual(["sunday: A, same"]);
  });
});
