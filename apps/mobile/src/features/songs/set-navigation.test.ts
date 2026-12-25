import { createOptimisticBasicPlanItem } from "@pcobooster/planning-center-models/plan-item-order";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import { setNeighbors, setSongs } from "./set-navigation";

const song = (
  id: string,
  songId: string,
  title: string,
  key: PlanItem["key"] = null
): PlanItem => ({
  ...createOptimisticBasicPlanItem(id, "item", 0),
  title,
  itemType: "song",
  song: { id: songId, title, author: "", themes: "", lastScheduledAt: null },
  key,
});

const set = setSongs([
  { ...createOptimisticBasicPlanItem("1", "header", 0), title: "Worship" },
  song("2", "501", "Morning Light", {
    id: "9",
    name: "Original",
    startingKey: "G",
    endingKey: null,
  }),
  { ...createOptimisticBasicPlanItem("3", "item", 1), title: "Welcome" },
  song("4", "502", "Steady Ground"),
  song("5", "501", "Morning Light"),
]);

describe("moving through a set", () => {
  it("lists only the plan's songs, each with the chart the plan asks for", () => {
    expect(set.map((entry) => entry.itemId)).toStrictEqual(["2", "4", "5"]);
    expect(set[0]).toStrictEqual({
      itemId: "2",
      songId: "501",
      title: "Morning Light",
      arrangementId: null,
      target: "key-9",
      key: "G",
    });
  });

  it("skips a warm-up that opens the order", () => {
    const opening = setSongs([
      { ...song("1", "500", "Scales"), sequence: 0 },
      {
        ...createOptimisticBasicPlanItem("2", "header", 1),
        title: "Worship",
        sequence: 1,
      },
      { ...song("3", "501", "Morning Light"), sequence: 2 },
    ]);
    expect(opening.map(({ title }) => title)).toStrictEqual(["Morning Light"]);
  });

  it("finds the songs on either side", () => {
    const { previous, next } = setNeighbors(set, "502", "4");
    expect(previous?.itemId).toBe("2");
    expect(next?.itemId).toBe("5");
  });

  it("tells a repeated song's places apart, and starts at its first", () => {
    const reprise = setNeighbors(set, "501", "5");
    expect(reprise.previous?.itemId).toBe("4");
    expect(reprise.next).toBeNull();
    const first = setNeighbors(set, "501");
    expect(first.previous).toBeNull();
    expect(first.next?.itemId).toBe("4");
  });

  it("offers nothing for a song the plan no longer has", () => {
    expect(setNeighbors(set, "999")).toStrictEqual({
      previous: null,
      next: null,
    });
  });
});
