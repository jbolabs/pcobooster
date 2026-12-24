import { setFlow } from "@pcobooster/planning-center-models/set-flow";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const item = (
  id: string,
  itemType: PlanItem["itemType"],
  bpm: number | null = null
): PlanItem => ({
  id,
  title: id,
  itemType,
  sequence: 0,
  servicePosition: "during",
  length: null,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: null,
  arrangement:
    itemType === "song"
      ? {
          id: `arrangement-${id}`,
          name: "Default",
          sequence: [],
          length: null,
          archivedAt: null,
          bpm,
          meter: "4/4",
        }
      : null,
  key: null,
  layout: null,
});

describe(setFlow, () => {
  it("spreads tempos from the slowest song to the fastest", () => {
    const flow = setFlow([
      item("opener", "song", 140),
      item("middle", "song", 100),
      item("closer", "song", 60),
    ]);

    expect(flow.map((song) => song.height)).toStrictEqual([1, 0.5, 0]);
  });

  it("keeps a small tempo change small and centered", () => {
    const flow = setFlow([item("a", "song", 70), item("b", "song", 74)]);

    expect(flow.map((song) => song.height)).toStrictEqual([0.45, 0.55]);
  });

  it("breaks the line at a header but not at a prayer", () => {
    const flow = setFlow([
      item("Worship", "header"),
      item("a", "song", 120),
      item("prayer", "item"),
      item("b", "song", 80),
      item("Response", "header"),
      item("c", "song", 72),
    ]);

    expect(flow.map((song) => [song.itemId, song.continues])).toStrictEqual([
      ["a", false],
      ["b", true],
      ["c", false],
    ]);
  });

  it("keeps a song without a tempo in its place", () => {
    const flow = setFlow([
      item("a", "song", 120),
      item("unknown", "song"),
      item("b", "song", 0),
      item("c", "song", 80),
    ]);

    expect(flow.map((song) => song.bpm)).toStrictEqual([120, null, null, 80]);
  });

  it("shows nothing until two songs have tempos", () => {
    const flows = [
      setFlow([item("a", "song", 120), item("b", "song")]),
      setFlow([item("a", "song", 120), item("b", "song", 90)]),
    ];

    expect(flows.map((flow) => flow.length)).toStrictEqual([0, 2]);
  });
});
