import { describe, expect, it } from "vitest";

import { decodeChartTextSize, stepChartTextSize } from "./chart-text-size";

describe("chart text size", () => {
  it("keeps a saved size and falls back to the system size", () => {
    expect(decodeChartTextSize(1.5)).toBe(1.5);
    expect(decodeChartTextSize(7)).toBe(1);
    expect(decodeChartTextSize(null)).toBe(1);
  });

  it("steps through the sizes and stops at each end", () => {
    expect(stepChartTextSize(1, "larger")).toBe(1.25);
    expect(stepChartTextSize(1, "smaller")).toBe(0.8);
    expect(stepChartTextSize(1.8, "larger")).toBeNull();
    expect(stepChartTextSize(0.8, "smaller")).toBeNull();
  });
});
