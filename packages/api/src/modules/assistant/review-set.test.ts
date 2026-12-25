import { reviewSet } from "@pcobooster/api/modules/assistant/review-set";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const item = (
  id: string,
  title: string,
  overrides: Partial<PlanItem> = {}
): PlanItem => ({
  id,
  title,
  itemType: "item",
  sequence: 0,
  servicePosition: "during",
  length: 60,
  description: "Ask Jordan to pray",
  htmlDetails: "",
  customArrangementSequence: [],
  song: null,
  arrangement: null,
  key: null,
  layout: null,
  ...overrides,
});

const song = (
  id: string,
  title: string,
  key: string,
  lastScheduledAt: Date | null = null
) =>
  item(id, title, {
    itemType: "song",
    length: 300,
    song: { id: `s${id}`, title, author: "", themes: "", lastScheduledAt },
    key: { id: `k${id}`, name: key, startingKey: key, endingKey: null },
  });

describe(reviewSet, () => {
  it("rates each key change, offers ideas for rough ones, and flags repeats", () => {
    const review = reviewSet(
      [
        // Planning Center gives a song on a coming plan that plan's date as its last.
        song("1", "Abide", "G", new Date("2026-10-04T17:00:00Z")),
        song("2", "Way Maker", "D"),
        song("3", "King of Kings", "Ab"),
        item("4", "Welcome", { length: null }),
      ],
      new Date("2026-10-04T17:00:00Z"),
      new Map([["s1", new Date("2026-09-20T17:00:00Z")]])
    );

    expect(review.totalSeconds).toBe(900);
    expect(review.items).toMatchObject([
      { title: "Abide", songId: "s1", key: "G", daysSinceLastSung: 14 },
      {
        title: "Way Maker",
        keyChange: { from: "G", to: "D", rating: "smooth", ideas: [] },
      },
      {
        title: "King of Kings",
        keyChange: {
          from: "D",
          to: "Ab",
          rating: "rough",
          why: "Tritone apart: no shared notes",
        },
      },
      { title: "Welcome", type: "item", lengthSeconds: null },
    ]);
    expect(review.items[2]?.keyChange?.ideas).toHaveLength(2);
  });

  it("leaves out an item's own notes, which can name people", () => {
    const review = reviewSet([item("1", "Prayer")], null, new Map());

    expect(review.items).toStrictEqual([
      { title: "Prayer", type: "item", lengthSeconds: 60 },
    ]);
  });
});
