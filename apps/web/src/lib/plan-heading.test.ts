import { describe, expect, it } from "vitest";

import { buildPlanSubtitle } from "@/lib/plan-heading";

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
