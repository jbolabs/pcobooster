import { describe, expect, it } from "vitest";

import { buildPlanSubtitle, planSubtitlesOf } from "@/lib/plan-heading";

describe(buildPlanSubtitle, () => {
  it.each([
    ["Hope arrives", "Advent", "Hope arrives · Advent"],
    ["", "Advent", "Advent"],
    ["Hope arrives", undefined, "Hope arrives"],
    ["Advent", "Advent", "Advent"],
    ["Sunday Gathering: Hope arrives", undefined, "Hope arrives"],
    ["sunday gathering", "Advent", "Advent"],
    ["Sunday Gathering", undefined, null],
    ["", undefined, null],
  ])("reads %j in series %j as %j", (title, series, subtitle) => {
    expect(buildPlanSubtitle("Sunday Gathering", title, series)).toBe(subtitle);
  });
});

describe(planSubtitlesOf, () => {
  it("names each plan by its title and series when the series differ", () => {
    const { shared, subtitles } = planSubtitlesOf("Sunday", [
      { id: "1", title: "Hope arrives", seriesTitle: "Advent" },
      { id: "2", title: "", seriesTitle: "Acts" },
      { id: "3", title: "Sunday" },
    ]);
    expect(shared).toBeNull();
    expect([...subtitles.values()]).toStrictEqual([
      "Hope arrives · Advent",
      "Acts",
      null,
    ]);
  });

  it("says a series every plan shares once", () => {
    const { shared, subtitles } = planSubtitlesOf("Sunday", [
      { id: "1", title: "Hope arrives", seriesTitle: "Advent" },
      { id: "2", title: "Advent", seriesTitle: "Advent " },
      { id: "3", title: "", seriesTitle: "Advent" },
    ]);
    expect(shared).toBe("Advent");
    expect([...subtitles.values()]).toStrictEqual(["Hope arrives", null, null]);
  });

  it("keeps the series of a single plan with that plan", () => {
    const { shared, subtitles } = planSubtitlesOf("Sunday", [
      { id: "1", title: "", seriesTitle: "Advent" },
    ]);
    expect(shared).toBeNull();
    expect(subtitles.get("1")).toBe("Advent");
  });

  it("says a title every plan shares once too", () => {
    const { shared, subtitles } = planSubtitlesOf("Sunday", [
      { id: "1", title: "Morning gathering", seriesTitle: "Advent" },
      { id: "2", title: "Morning gathering", seriesTitle: "Acts" },
    ]);
    expect(shared).toBe("Morning gathering");
    expect([...subtitles.values()]).toStrictEqual(["Advent", "Acts"]);
  });
});
