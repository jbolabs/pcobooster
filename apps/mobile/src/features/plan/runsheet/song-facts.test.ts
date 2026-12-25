import { createOptimisticBasicPlanItem } from "@pcobooster/planning-center-models/plan-item-order";
import { describe, expect, it } from "vitest";

import { goesAfterRow, previewFactRows } from "./song-facts";

describe("song facts", () => {
  it("lists keys, tempos and how the key meets the song before, as facts", () => {
    expect(
      previewFactRows(
        {
          summary: null,
          keys: ["G", "Bb"],
          tempos: ["72 bpm · 4/4"],
          keyChange: { key: "G", change: "up a whole step" },
        },
        { title: "Opener", endKey: "F" }
      )
    ).toStrictEqual({
      keys: ["G", "B♭"],
      rows: [
        { label: "Tempo", value: "72 bpm · 4/4" },
        { label: "After F", value: "G, up a whole step" },
      ],
      empty: false,
    });
    expect(
      previewFactRows(
        { summary: null, keys: [], tempos: [], keyChange: null },
        null
      )
    ).toStrictEqual({ keys: [], rows: [], empty: true });
  });

  it("names the row a new song will follow, song or header", () => {
    const items = [
      { ...createOptimisticBasicPlanItem("1", "header", 1), title: "Worship" },
      { ...createOptimisticBasicPlanItem("2", "item", 2), title: " Welcome " },
    ];
    expect([
      goesAfterRow(items, "1"),
      goesAfterRow(items, "2"),
      goesAfterRow(items, null),
    ]).toStrictEqual([
      { label: "Goes after", value: "Worship" },
      { label: "Goes after", value: "Welcome" },
      null,
    ]);
  });
});
