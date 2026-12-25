import {
  adjacentStep,
  formatPlaybackTime,
  initialLoop,
  playedSequence,
  practiceSetlist,
  resolvePracticeItem,
  stepPosition,
  stepTextSize,
  withSongPractice,
} from "@pcobooster/planning-center-models/practice";
import type {
  PlanItem,
  PlanItemType,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const item = (
  id: string,
  itemType: PlanItemType,
  overrides: Partial<PlanItem> = {}
): PlanItem => ({
  id,
  title: `Item ${id}`,
  itemType,
  sequence: Number(id),
  servicePosition: "during",
  length: null,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: null,
  arrangement: null,
  key: null,
  layout: null,
  ...overrides,
});

/** Pre-service: a welcome. Worship: two songs around a prayer. Response: a video. */
const plan = [
  item("1", "header"),
  item("2", "item"),
  item("3", "header"),
  item("4", "song"),
  item("5", "item"),
  item("6", "song"),
  item("7", "header"),
  item("8", "header"),
  item("9", "media"),
];

const ids = (entries: readonly { readonly id: string }[]) =>
  entries.map(({ id }) => id);

describe(practiceSetlist, () => {
  it("groups items under their headers and drops empty headers", () => {
    expect(
      practiceSetlist([item("0", "item"), ...plan]).map((group) => [
        group.header?.id ?? null,
        ids(group.items),
      ])
    ).toStrictEqual([
      [null, ["0"]],
      ["1", ["2"]],
      ["3", ["4", "5", "6"]],
      ["8", ["9"]],
    ]);
  });
});

describe(resolvePracticeItem, () => {
  it("opens the item asked for, else the first song", () => {
    expect(resolvePracticeItem(plan, "5")?.id).toBe("5");
    expect(resolvePracticeItem(plan, "gone")?.id).toBe("4");
    expect(resolvePracticeItem(plan, "3")?.id).toBe("4");
    expect(resolvePracticeItem(plan)?.id).toBe("4");
  });

  it("opens the first song, not the countdown before it", () => {
    expect(
      resolvePracticeItem([
        item("1", "media"),
        item("2", "item"),
        item("3", "song"),
      ])?.id
    ).toBe("3");
    expect(
      resolvePracticeItem([item("1", "item"), item("2", "media")])?.id
    ).toBe("2");
  });

  it("falls back to any item, and to nothing for an empty plan", () => {
    expect(
      resolvePracticeItem([item("1", "header"), item("2", "item")])?.id
    ).toBe("2");
    expect(resolvePracticeItem([])).toBeNull();
  });
});

describe(adjacentStep, () => {
  it("steps over headers and plain items to songs and media", () => {
    const at = (id: string) => plan.find((entry) => entry.id === id) ?? plan[0];
    expect(adjacentStep(plan, at("4"), "next")?.id).toBe("6");
    expect(adjacentStep(plan, at("6"), "next")?.id).toBe("9");
    expect(adjacentStep(plan, at("6"), "previous")?.id).toBe("4");
    expect(adjacentStep(plan, at("5"), "previous")?.id).toBe("4");
    expect(adjacentStep(plan, at("2"), "next")?.id).toBe("4");
  });

  it("stops at either end", () => {
    const at = (id: string) => plan.find((entry) => entry.id === id) ?? plan[0];
    expect(adjacentStep(plan, at("9"), "next")).toBeNull();
    expect(adjacentStep(plan, at("4"), "previous")).toBeNull();
  });
});

describe("a warm-up kept as a song", () => {
  const warmUp = item("1", "song");
  const items = [warmUp, item("2", "header"), item("3", "song")];

  it("is no step, but still opens when asked for", () => {
    expect(resolvePracticeItem(items)?.id).toBe("3");
    expect(resolvePracticeItem(items, "1")?.id).toBe("1");
    expect(adjacentStep(items, items[2], "previous")).toBeNull();
    expect(adjacentStep(items, warmUp, "next")?.id).toBe("3");
    expect(stepPosition(items, items[2])).toStrictEqual({
      position: 1,
      total: 1,
    });
  });
});

describe(stepPosition, () => {
  it("counts songs and media only", () => {
    expect(stepPosition(plan, plan[5])).toStrictEqual({
      position: 2,
      total: 3,
    });
    expect(stepPosition(plan, plan[1])).toBeNull();
  });

  it("leaves backups out of the count, yet a step away", () => {
    const [last, backup] = [item("2", "song"), item("4", "song")];
    const items = [
      item("1", "song"),
      last,
      item("3", "header", { title: "Backup" }),
      backup,
    ];
    expect([
      stepPosition(items, last),
      stepPosition(items, backup),
      adjacentStep(items, last, "next")?.id,
    ]).toStrictEqual([{ position: 2, total: 2 }, null, "4"]);
  });
});

describe(playedSequence, () => {
  const arrangement = {
    id: "a",
    name: "Default",
    sequence: ["Verse 1", "Chorus"],
    length: null,
    archivedAt: null,
  };

  it("prefers the plan's own sequence to the arrangement's", () => {
    expect(
      playedSequence(
        item("1", "song", {
          arrangement,
          customArrangementSequence: ["Chorus"],
        })
      )
    ).toStrictEqual(["Chorus"]);
    expect(playedSequence(item("1", "song", { arrangement }))).toStrictEqual([
      "Verse 1",
      "Chorus",
    ]);
    expect(playedSequence(item("1", "item"))).toStrictEqual([]);
  });
});

describe(stepTextSize, () => {
  it("steps one size and stops at the ends", () => {
    expect(stepTextSize("base", 1)).toBe("lg");
    expect(stepTextSize("2xl", 1)).toBe("2xl");
    expect(stepTextSize("sm", -1)).toBe("sm");
  });
});

describe(withSongPractice, () => {
  const songs = { a1: { capo: 3 } } as const;

  it("saves a song's capo and key, and forgets one set back to the defaults", () => {
    expect(withSongPractice(songs, "a2", { capo: 2, key: "A" })).toStrictEqual({
      a1: { capo: 3 },
      a2: { capo: 2, key: "A" },
    });
    expect(withSongPractice(songs, "a1", { capo: 0 })).toStrictEqual({});
  });
});

describe(formatPlaybackTime, () => {
  it("reads minutes and seconds", () => {
    expect(formatPlaybackTime(187.6)).toBe("3:07");
    expect(formatPlaybackTime(0)).toBe("0:00");
    expect(formatPlaybackTime(Number.NaN)).toBe("0:00");
  });
});

describe(initialLoop, () => {
  it("selects fifteen seconds without exceeding the recording", () => {
    expect(initialLoop(30, 120)).toStrictEqual({ start: 30, end: 45 });
    expect(initialLoop(118, 120)).toStrictEqual({ start: 105, end: 120 });
    expect(initialLoop(0, 5)).toStrictEqual({ start: 0, end: 5 });
  });
});
