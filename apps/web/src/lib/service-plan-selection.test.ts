import { describe, expect, it } from "vitest";

import {
  defaultServiceTypeId,
  lastDayOfWindows,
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
