import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isSoon } from "@/lib/schedule/upcoming";

describe(isSoon, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime("2026-12-26T18:00:00Z");
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("covers the next seven days, and nothing before or after", () => {
    expect(isSoon("2026-12-26T17:00:00Z")).toBeFalsy();
    expect(isSoon("2026-12-27T18:00:00Z")).toBeTruthy();
    expect(isSoon("2027-01-02T18:00:00Z")).toBeTruthy();
    expect(isSoon("2027-01-03T18:00:00Z")).toBeFalsy();
  });
});
