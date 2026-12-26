import { describe, expect, it } from "vitest";

import {
  defaultServiceTypeId,
  lastDayOfWindows,
  loadsMoreAtEnd,
  servicePlanWindows,
} from "./service-plan-selection";

describe(servicePlanWindows, () => {
  it("starts with 30 days without loading history", () => {
    expect(servicePlanWindows("2026-10-13", 0, 1)).toStrictEqual([
      { startDay: "2026-10-13", days: "30" },
    ]);
  });

  it("extends beyond the first month without gaps or overlapping days", () => {
    expect(servicePlanWindows("2026-10-13", 2, 3)).toStrictEqual([
      { startDay: "2026-09-15", days: "14" },
      { startDay: "2026-09-29", days: "14" },
      { startDay: "2026-10-13", days: "30" },
      { startDay: "2026-11-12", days: "14" },
      { startDay: "2026-11-26", days: "14" },
    ]);
  });
});

describe(defaultServiceTypeId, () => {
  const serviceTypes = [{ id: "sunday" }, { id: "youth" }, { id: "midweek" }];

  it("opens the plan's own service type before the ones shown on Services", () => {
    expect(defaultServiceTypeId(serviceTypes, ["youth"], "midweek")).toBe(
      "midweek"
    );
  });

  it("opens the first one shown on Services that still exists", () => {
    expect(defaultServiceTypeId(serviceTypes, ["archived", "youth"])).toBe(
      "youth"
    );
  });

  it("falls back to the first service type", () => {
    expect(defaultServiceTypeId(serviceTypes, null, "archived")).toBe("sunday");
  });
});

describe(lastDayOfWindows, () => {
  it("counts the first day, so 30 days from Oct 13 end on Nov 11", () => {
    expect(lastDayOfWindows([{ startDay: "2026-10-13", days: "30" }])).toBe(
      "2026-11-11"
    );
  });

  it("reads the latest window", () => {
    expect(
      lastDayOfWindows([
        { startDay: "2026-10-13", days: "30" },
        { startDay: "2026-11-12", days: "14" },
      ])
    ).toBe("2026-11-25");
  });
});

describe(loadsMoreAtEnd, () => {
  const end = {
    windowsAhead: 1,
    searching: false,
    lastWindowHasPlans: false,
    servesLater: false,
  };

  it("stops at a stretch with no plans", () => {
    expect(loadsMoreAtEnd(end)).toBeFalsy();
    expect(loadsMoreAtEnd({ ...end, lastWindowHasPlans: true })).toBeTruthy();
  });

  it("goes on past an empty stretch to a plan the person serves on", () => {
    expect(loadsMoreAtEnd({ ...end, servesLater: true })).toBeTruthy();
  });

  it("follows a search or a gap about 12 weeks, and a full list for as long as it goes", () => {
    const far = { ...end, windowsAhead: 5 };
    expect(loadsMoreAtEnd({ ...far, servesLater: true })).toBeFalsy();
    expect(
      loadsMoreAtEnd({ ...far, lastWindowHasPlans: true, searching: true })
    ).toBeFalsy();
    expect(loadsMoreAtEnd({ ...far, lastWindowHasPlans: true })).toBeTruthy();
  });
});
