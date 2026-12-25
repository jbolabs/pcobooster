import { describe, expect, it } from "vitest";

import { planTitlesEdit, replacedTitles } from "@/lib/plan-titles";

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
