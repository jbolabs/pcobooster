import { describe, expect, it } from "vitest";

import { isWithinWeek } from "./soon";

describe(isWithinWeek, () => {
  const now = new Date("2026-10-01T12:00:00Z");

  it.each([
    ["2026-10-04T17:00:00Z", true],
    ["2026-10-08T12:00:00Z", true],
    ["2026-10-08T12:00:01Z", false],
    ["2026-10-01T11:59:59Z", false],
  ])("%s is pressing: %s", (instant, expected) => {
    expect(isWithinWeek(new Date(instant), now)).toBe(expected);
  });
});
