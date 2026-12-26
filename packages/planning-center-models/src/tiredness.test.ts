import {
  describeTiredness,
  measureTiredness,
  summarizeTeamTiredness,
  tirednessDaysAround,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import type { TirednessDay } from "@pcobooster/planning-center-models/tiredness";
import type { ServiceHistoryItem } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const services = (...offsets: number[]): TirednessDay[] =>
  offsets.map((offset) => ({ offset, kind: "service" }));
const rehearsals = (...offsets: number[]): TirednessDay[] =>
  offsets.map((offset) => ({ offset, kind: "rehearsal" }));

const EVERY_SUNDAY = [-28, -21, -14, -7, 7, 14, 21, 28];

describe(measureTiredness, () => {
  it("runs from nothing scheduled to serving every week", () => {
    expect(
      [
        [],
        services(-28),
        services(-14, -28, 14, 28),
        services(-7, -14, -21, -28),
        services(...EVERY_SUNDAY),
      ].map((days) => {
        const tiredness = measureTiredness(days);
        return [tiredness, tirednessLevel(tiredness)];
      })
    ).toStrictEqual([
      [0, "rested"],
      [10, "rested"],
      [43, "busy"],
      [67, "tired"],
      [100, "tired"],
    ]);
  });

  it("counts closer weeks, services already served, and services over rehearsals for more", () => {
    expect(
      [services(-7), services(-21), services(7), rehearsals(-7)].map(
        measureTiredness
      )
    ).toStrictEqual([24, 14, 12, 6]);
  });

  it("stops at 100 when someone serves more than once a week", () => {
    expect(measureTiredness(services(...EVERY_SUNDAY, -3, -10, -17, 4))).toBe(
      100
    );
  });
});

const item = (
  planId: string,
  date: string,
  overrides: Partial<ServiceHistoryItem> = {}
): ServiceHistoryItem => ({
  id: `${planId}-${date}`,
  sourceScheduleId: `schedule-${planId}`,
  planId,
  date: new Date(date),
  teamPositionName: "Drums",
  status: "C",
  timeType: "service",
  ...overrides,
});

describe(tirednessDaysAround, () => {
  it("keeps one entry per congregation day, without this plan or anything declined", () => {
    expect(
      tirednessDaysAround(
        [
          item("this-plan", "2026-09-27T17:00:00Z"),
          item("this-plan", "2026-09-25T02:00:00Z", { timeType: "rehearsal" }),
          item("last-week", "2026-09-20T15:00:00Z"),
          item("last-week", "2026-09-20T17:00:00Z"),
          item("turned-down", "2026-09-13T17:00:00Z", { status: "D" }),
          // Wednesday September 30, 8:00 PM in Los Angeles; Thursday in UTC.
          item("next-week", "2026-10-01T03:00:00Z", { timeType: "rehearsal" }),
          item("long-ago", "2026-08-02T17:00:00Z"),
        ],
        {
          referenceDate: new Date("2026-09-27T17:00:00Z"),
          orgTimeZone: "America/Los_Angeles",
          planId: "this-plan",
        }
      )
    ).toStrictEqual([
      { offset: -7, kind: "service" },
      { offset: 3, kind: "rehearsal" },
    ]);
  });
});

describe(describeTiredness, () => {
  it("counts the days on each side of the plan", () => {
    expect(
      describeTiredness([...services(-7, -14, 0, 7), ...rehearsals(-10)])
    ).toStrictEqual([
      "Served 2 days in the 4 weeks before",
      "Rehearsed 1 other day in the 4 weeks before",
      "On another plan that day",
      "Serving 1 day in the 4 weeks after",
    ]);
  });

  it("speaks of the last and next weeks around today", () => {
    expect(
      describeTiredness([...services(-7, 0, 7), ...rehearsals(-10, 9)], "today")
    ).toStrictEqual([
      "Served 1 day in the last 4 weeks",
      "Rehearsed 1 other day in the last 4 weeks",
      "On a plan today",
      "Serving 1 day in the next 4 weeks",
      "Rehearsing 1 other day in the next 4 weeks",
    ]);
    expect(describeTiredness([], "today")).toStrictEqual([
      "Nothing scheduled in the last or next 4 weeks",
    ]);
  });
});

const team = (...scores: (number | undefined)[]) =>
  summarizeTeamTiredness(scores.map((tiredness) => ({ tiredness })));

describe(summarizeTeamTiredness, () => {
  it("is worn out once half of the people it knows about are tired", () => {
    expect([
      team(80, 60, 30, 0),
      team(80, 59, 30, 0),
      team(80),
      team(0, 0),
    ]).toStrictEqual([
      { measured: 4, tired: 2, wornOut: true },
      { measured: 4, tired: 1, wornOut: false },
      { measured: 1, tired: 1, wornOut: true },
      { measured: 2, tired: 0, wornOut: false },
    ]);
  });
});
