import { describe, expect, it } from "vitest";

import type { DemoPlanItem, PlanItemWhen } from "./fixtures";
import { itemStarts } from "./plan-model";

const item = (
  id: string,
  seconds: number,
  when: PlanItemWhen
): DemoPlanItem => ({ id, title: id, kind: "item", notes: "", seconds, when });

describe(itemStarts, () => {
  it("leads up to the service, runs through it, and follows it", () => {
    const starts = itemStarts([
      item("countdown", 300, "pre"),
      item("song", 240, "during"),
      item("sermon", 1800, "during"),
      item("benediction", 120, "post"),
    ]);
    expect(Object.fromEntries(starts)).toStrictEqual({
      countdown: -300,
      song: 0,
      sermon: 240,
      benediction: 2040,
    });
  });
});
