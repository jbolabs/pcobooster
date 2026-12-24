import { describe, expect, it } from "vitest";

import { returnPlanItem } from "./plan-item-order";
import type { PlanItem } from "./types";

const planItem = (id: string): PlanItem => ({
  id,
  title: id,
  sequence: 1,
  itemType: "item",
  servicePosition: "during",
  length: null,
  description: "",
  song: null,
  arrangement: null,
  key: null,
  htmlDetails: "",
  customArrangementSequence: [],
  layout: null,
});

const idsAfter = (now: string[], itemId: string, earlier: string[]) =>
  returnPlanItem(now.map(planItem), itemId, earlier).map((item) => item.id);

describe("returning an item to its earlier place", () => {
  it("restores the earlier order", () => {
    expect(idsAfter(["b", "c", "a"], "a", ["a", "b", "c"])).toStrictEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("follows the nearest earlier item that is still there", () => {
    expect(idsAfter(["c", "a", "new"], "c", ["a", "gone", "c"])).toStrictEqual([
      "a",
      "c",
      "new",
    ]);
  });

  it("leaves the plan alone when the item is gone", () => {
    expect(idsAfter(["a", "b"], "c", ["c", "a", "b"])).toStrictEqual([
      "a",
      "b",
    ]);
  });
});
