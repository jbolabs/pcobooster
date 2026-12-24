import type {
  PlanItem,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { savedPlanItems, savedTeamPositions } from "@/lib/plan-cache";

const SAVED_AT = Date.parse("2026-12-24T18:00:00.000Z");

const installBrowser = () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      get length() {
        return storage.size;
      },
      getItem: (key: string) => storage.get(key) ?? null,
      key: (index: number) => [...storage.keys()][index] ?? null,
      removeItem: (key: string) => {
        storage.delete(key);
      },
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
    },
  });
  vi.useFakeTimers();
  vi.setSystemTime(SAVED_AT);
};

const items = (): PlanItem[] => [
  {
    id: "item-1",
    title: "Opening Song",
    itemType: "song",
    sequence: 1,
    servicePosition: "during",
    length: 300,
    description: "",
    htmlDetails: "",
    customArrangementSequence: ["Verse 1", "Chorus"],
    song: {
      id: "song-1",
      title: "Opening Song",
      author: "Author",
      themes: "Praise",
      lastScheduledAt: new Date("2026-05-17T16:00:00.000Z"),
    },
    arrangement: null,
    key: null,
    layout: null,
  },
];

const roster = (): TeamPositionGroup[] => [
  {
    teamId: "team-1",
    teamName: "Vocals",
    positions: [
      {
        id: "position-1",
        name: "Alto",
        teamId: "team-1",
        teamName: "Vocals",
        neededCount: 1,
        filledPendingCount: 1,
        filledConfirmedCount: 0,
        filledPeople: [
          {
            id: "person-1",
            planPersonId: "plan-person-1",
            name: "June Albright",
            status: "pending",
            rawStatus: "U",
            photoThumbnailUrl: null,
            notification: null,
          },
        ],
      },
    ],
  },
];

describe("plan cache", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    installBrowser();
  });

  it("opens a plan's items with their dates and the time they were saved", () => {
    savedPlanItems.write("st-1", "plan-1", items());

    const saved = savedPlanItems.read("st-1", "plan-1");

    expect(saved?.savedAt).toBe(1_798_135_200_000);
    expect(saved?.data[0].song?.lastScheduledAt?.toISOString()).toBe(
      "2026-05-17T16:00:00.000Z"
    );
  });

  it("keeps each plan's items apart", () => {
    savedPlanItems.write("st-1", "plan-1", items());

    expect([
      savedPlanItems.read("st-1", "plan-1")?.data[0]?.id,
      savedPlanItems.read("st-1", "plan-2")?.data[0]?.id,
      savedPlanItems.read("st-2", "plan-1")?.data[0]?.id,
    ]).toStrictEqual(["item-1", undefined, undefined]);
  });

  it("shows a saved roster but always as stale, so replies since then load", () => {
    savedTeamPositions.write("st-1", "plan-1", roster());

    const saved = savedTeamPositions.read("st-1", "plan-1");

    expect(saved?.savedAt).toBe(0);
    expect(saved?.data[0].positions[0].filledPeople?.[0]?.name).toBe(
      "June Albright"
    );
  });
});
