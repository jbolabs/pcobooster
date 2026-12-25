import {
  churchOccasion,
  datedPlanLabel,
  datePlans,
  defaultPlanSource,
  easterDay,
  matchesPlanSearch,
  nextPlanDay,
  reachesLastYear,
  repeatPlanDays,
  suggestPlanSources,
  suggestTeamSources,
} from "@pcobooster/planning-center-models/new-plan";
import type { DatedPlan } from "@pcobooster/planning-center-models/new-plan";
import type { Plan } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const plan = (id: string, sortDate: string): Plan => ({
  id,
  title: "",
  createdAt: new Date("2025-01-01T00:00:00Z"),
  sortDate: new Date(sortDate),
});

describe(easterDay, () => {
  it.each([
    [2024, "2024-03-31"],
    [2025, "2025-04-20"],
    [2026, "2026-04-05"],
    [2027, "2027-03-28"],
    [2038, "2038-04-25"],
  ])("finds Easter %i", (year, day) => {
    expect(easterDay(year)).toBe(day);
  });
});

describe(churchOccasion, () => {
  it.each([
    ["2027-03-21", "Palm Sunday"],
    ["2027-03-26", "Good Friday"],
    ["2027-03-28", "Easter"],
    ["2027-05-16", "Pentecost"],
    ["2026-12-24", "Christmas Eve"],
    ["2027-01-10", null],
  ])("names %s %s", (day, occasion) => {
    expect(churchOccasion(day)).toBe(occasion);
  });
});

// The evening Good Friday service is already Saturday in UTC.
const datedPast = datePlans(
  [
    plan("easter-2025", "2025-04-20T16:00:00Z"),
    plan("january-2026", "2026-01-11T17:00:00Z"),
    plan("good-friday-2026", "2026-04-04T02:00:00Z"),
    plan("easter-2026", "2026-04-05T16:00:00Z"),
    plan("latest", "2026-12-20T17:00:00Z"),
  ],
  "America/Los_Angeles"
);

const suggested = (day: string) =>
  suggestPlanSources(datedPast, day).map((suggestion) => [
    suggestion.plan.id,
    suggestion.reason,
  ]);

const teamReasons = (day: string) =>
  suggestTeamSources(datedPast, day).map(({ reason }) => reason);

describe(suggestPlanSources, () => {
  it("offers last Easter for Easter, though the date moved", () => {
    expect(suggested("2027-03-28")).toStrictEqual([
      ["easter-2026", "Last Easter"],
      ["latest", "Most recent"],
    ]);
  });

  it("reads each plan's occasion in the organization's zone", () => {
    expect(suggested("2027-03-26")[0]).toStrictEqual([
      "good-friday-2026",
      "Last Good Friday",
    ]);
  });

  it("offers the same week a year earlier for an ordinary Sunday", () => {
    expect(suggested("2027-01-10")).toStrictEqual([
      ["january-2026", "A year earlier"],
      ["latest", "Most recent"],
    ]);
  });
});

describe(suggestTeamSources, () => {
  it("starts an ordinary Sunday from the most recent team", () => {
    expect(teamReasons("2027-01-10")).toStrictEqual([
      "Most recent",
      "A year earlier",
    ]);
  });

  it("starts Easter from last Easter’s team", () => {
    expect(teamReasons("2027-03-28")).toStrictEqual([
      "Last Easter",
      "Most recent",
    ]);
  });
});

describe(matchesPlanSearch, () => {
  const easter = {
    plan: { ...plan("easter", "2026-04-05T16:00:00Z"), title: "He Is Risen" },
    day: "2026-04-05",
  };

  it.each([
    ["easter 2026", true],
    ["risen apr", true],
    ["easter 2025", false],
  ])("searches titles, dates, and occasions for %s", (search, matches) => {
    expect(matchesPlanSearch(easter, search)).toBe(matches);
  });
});

describe(nextPlanDay, () => {
  it.each([
    ["a weekly service", ["2027-01-03", "2027-01-10"], "2027-01-17"],
    ["a monthly service", ["2027-01-01", "2027-01-29"], "2027-02-26"],
    [
      "a first-Sunday service into a month five weeks away",
      ["2026-11-01", "2026-12-06", "2027-01-03"],
      "2027-02-07",
    ],
    ["services days apart", ["2027-01-06", "2027-01-10"], "2027-01-17"],
    ["a service last held a while ago", ["2026-12-06"], "2026-12-27"],
    ["a service with no plans", [], "2026-12-24"],
    [
      "one-off events within the week",
      ["2025-12-24", "2026-11-25"],
      "2026-12-30",
    ],
    [
      "a service every quarter",
      ["2026-03-25", "2026-06-24", "2026-09-23"],
      "2027-03-24",
    ],
    [
      "a yearly service",
      ["2024-12-24", "2025-12-23", "2026-12-22"],
      "2027-12-21",
    ],
    [
      "the open weeks before an Easter planned early",
      ["2026-12-13", "2026-12-20", "2026-12-27", "2027-01-03", "2027-03-28"],
      "2027-01-10",
    ],
    [
      "Sundays after a midweek Christmas Eve",
      ["2026-12-06", "2026-12-13", "2026-12-20", "2026-12-24"],
      "2026-12-27",
    ],
  ])("continues %s", (_name, days, next) => {
    expect(nextPlanDay(days, "2026-12-24")).toBe(next);
  });
});

describe(repeatPlanDays, () => {
  it("passes over a week that already has a plan", () => {
    expect(
      repeatPlanDays(
        ["2027-02-21", "2027-02-28", "2027-03-07", "2027-03-28"],
        "2027-03-14",
        3
      )
    ).toStrictEqual(["2027-03-14", "2027-03-21", "2027-04-04"]);
  });

  it("stays on the first Sunday of each month", () => {
    expect(
      repeatPlanDays(
        ["2026-11-01", "2026-12-06", "2027-01-03"],
        "2027-02-07",
        4
      )
    ).toStrictEqual(["2027-02-07", "2027-03-07", "2027-04-04", "2027-05-02"]);
  });

  it("stays on the last Sunday of each month", () => {
    expect(
      repeatPlanDays(["2026-10-25", "2026-11-29"], "2027-01-31", 4)
    ).toStrictEqual(["2027-01-31", "2027-02-28", "2027-03-28", "2027-04-25"]);
  });
});

const titledPlan = (id: string, title: string, day: string): DatedPlan => ({
  plan: { ...plan(id, `${day}T17:00:00Z`), title },
  day,
});

describe(reachesLastYear, () => {
  it("reads back far enough for an Easter that moved five weeks", () => {
    // Easter 2024 was March 31; Easter 2025 was April 20.
    expect(
      reachesLastYear(["2025-04-13", "2024-04-07"], "2025-04-20")
    ).toBeFalsy();
    expect(
      reachesLastYear(["2025-04-13", "2024-03-10"], "2025-04-20")
    ).toBeTruthy();
  });
});

describe(defaultPlanSource, () => {
  const past = [
    titledPlan("recent", "", "2026-03-22"),
    titledPlan("easter", "He Is Risen", "2025-04-20"),
  ];

  it("starts one Easter plan from last Easter, and a run of them from the most recent", () => {
    expect(defaultPlanSource(past, "2026-04-05", 1)?.plan.id).toBe("easter");
    expect(defaultPlanSource(past, "2026-04-05", 4)?.plan.id).toBe("recent");
  });

  it("names a plan by its title, or else its occasion", () => {
    expect(past.map(datedPlanLabel)).toStrictEqual([null, "He Is Risen"]);
    expect(datedPlanLabel(titledPlan("untitled", "", "2025-04-20"))).toBe(
      "Easter"
    );
  });
});
