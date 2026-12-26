import { describe, expect, it } from "vitest";

import { repeatDays, weekdayOfMonthLabel } from "./repeat-days";

const day = (dayKey: string) => ({ startDay: dayKey, endDay: dayKey });
const starts = (spans: readonly { startDay: string }[]) =>
  spans.map(({ startDay }) => startDay);

describe(repeatDays, () => {
  it("includes the last day it runs until", () => {
    expect(
      starts(repeatDays(day("2027-01-10"), "twoWeeks", "2027-02-21"))
    ).toStrictEqual(["2027-01-10", "2027-01-24", "2027-02-07", "2027-02-21"]);
  });

  it("keeps a weekend together over a clock change", () => {
    expect(
      repeatDays(
        { startDay: "2027-03-13", endDay: "2027-03-14" },
        "week",
        "2027-03-20"
      )
    ).toStrictEqual([
      { startDay: "2027-03-13", endDay: "2027-03-14" },
      { startDay: "2027-03-20", endDay: "2027-03-21" },
    ]);
  });

  it("finds the same Sunday of each month", () => {
    expect(
      starts(repeatDays(day("2026-12-13"), "month", "2027-03-31"))
    ).toStrictEqual(["2026-12-13", "2027-01-10", "2027-02-14", "2027-03-14"]);
  });

  it("takes a fifth Sunday as the last one", () => {
    expect(
      starts(repeatDays(day("2027-01-31"), "month", "2027-05-31"))
    ).toStrictEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-28",
      "2027-04-25",
      "2027-05-30",
    ]);
  });

  it("stops after half a year, and on an unfinished date", () => {
    expect(repeatDays(day("2027-01-03"), "week", "2099-01-01")).toHaveLength(
      27
    );
    expect(starts(repeatDays(day("2027-01-03"), "week", ""))).toStrictEqual([
      "2027-01-03",
    ]);
  });
});

describe(weekdayOfMonthLabel, () => {
  it("names the weekday by its place in the month", () => {
    expect([
      weekdayOfMonthLabel("2027-01-03"),
      weekdayOfMonthLabel("2027-01-13"),
      weekdayOfMonthLabel("2027-01-31"),
    ]).toStrictEqual(["first Sunday", "second Wednesday", "last Sunday"]);
  });
});
