import { describe, expect, it } from "vitest";

import {
  planTitlesEdit,
  plansJoiningSeries,
  replacedTitles,
} from "./plan-titles";

const saved = { title: "Hope arrives", seriesTitle: "Advent" };

describe(planTitlesEdit, () => {
  it("holds only what changed, trimmed", () => {
    expect(
      planTitlesEdit(saved, { title: " Peace arrives ", seriesTitle: "Advent" })
    ).toStrictEqual({ title: "Peace arrives" });
  });

  it("clears a title that was emptied", () => {
    expect(
      planTitlesEdit(saved, { title: "Hope arrives", seriesTitle: " " })
    ).toStrictEqual({ seriesTitle: "" });
  });

  it("is nothing when only the spacing differs", () => {
    expect(
      planTitlesEdit(saved, { title: "Hope arrives ", seriesTitle: "Advent" })
    ).toBeNull();
  });
});

describe(replacedTitles, () => {
  it("puts back only the title the edit touched", () => {
    expect(replacedTitles(saved, { seriesTitle: "Lent" })).toStrictEqual({
      seriesTitle: "Advent",
    });
  });
});

describe(plansJoiningSeries, () => {
  const later = [
    { id: "1", seriesTitle: undefined },
    { id: "2", seriesTitle: "Lent " },
    { id: "3", seriesTitle: "Advent" },
    { id: "4", seriesTitle: undefined },
  ].map((plan) => ({ ...plan, title: "", createdAt: new Date(0) }));

  it("takes the plans up to the last one, without those already in it", () => {
    expect(
      plansJoiningSeries(later, "3", "Lent").map(({ id }) => id)
    ).toStrictEqual(["1", "3"]);
  });

  it("takes none when the last plan isn’t listed", () => {
    expect([
      plansJoiningSeries(later, "", "Lent").length,
      plansJoiningSeries(later, "1", "Lent").length,
    ]).toStrictEqual([0, 1]);
  });
});
