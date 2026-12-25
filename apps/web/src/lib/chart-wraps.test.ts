import { describe, expect, it } from "vitest";

import { chartWraps } from "@/lib/chart-wraps";

describe(chartWraps, () => {
  it("wraps lyrics with chords in brackets, and chord lines that stand alone", () => {
    expect(
      chartWraps("INTRO\nG / / / | C / / / |\n\nVERSE 1\n[G]Morning [C]light")
    ).toBeTruthy();
    expect(chartWraps("Am  F\nC  G\n\nVERSE 1\nMorning light")).toBeTruthy();
    expect(chartWraps("")).toBeTruthy();
  });

  it("keeps chords above the words they belong to", () => {
    expect(chartWraps("VERSE 1\nG        C\nMorning light")).toBeFalsy();
  });
});
