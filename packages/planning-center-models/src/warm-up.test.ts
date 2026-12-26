import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";
import { describe, expect, it } from "vitest";

const entry = (
  id: string,
  itemType: PlanItem["itemType"],
  fields: Partial<PlanItem> = {}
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
  arrangement: null,
  key: null,
  layout: null,
  ...fields,
});

const inG = {
  key: { id: "k", name: "", startingKey: "G", endingKey: null },
};

const worship = entry("Worship", "header", { sequence: 1 });

describe(warmUpIdOf, () => {
  it("is a bare song set apart at the top by a header", () => {
    expect(warmUpIdOf([worship, entry("scales", "song")])).toBe("scales");
  });

  it("needs no header when it is called one", () => {
    const warmUp = { ...entry("scales", "song"), title: "VOCAL WARM UPS" };
    expect(warmUpIdOf([warmUp, entry("Kindle", "song", inG)])).toBe("scales");
  });

  it("is never a song someone still has to fill in", () => {
    const found = [
      [entry("new", "song"), entry("Kindle", "song", { ...inG, sequence: 1 })],
      [entry("Kindle", "song", inG), worship],
      [entry("Kindle", "song", { length: 200 }), worship],
      [worship, entry("new", "song", { sequence: 2 })],
      [entry("new", "song"), entry("Backup", "header", { sequence: 1 })],
      [entry("scales", "song"), worship],
    ].map((items) => warmUpIdOf(items));
    expect(found).toStrictEqual([null, null, null, null, null, "scales"]);
  });
});
