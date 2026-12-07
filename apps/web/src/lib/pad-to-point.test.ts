import { describe, expect, it } from "vitest";

import { padToPoint, tabbedLineWidth } from "@/lib/pad-to-point";

const chart = "VERSE 1\n[G]Amazing grace\n\nCHORUS";

describe(padToPoint, () => {
  it("pads the clicked line out to the clicked column", () => {
    expect(padToPoint(chart, 1, 4)).toStrictEqual({ at: 24, insert: "    " });
  });

  it("pads an empty line", () => {
    expect(padToPoint(chart, 2, 6)).toStrictEqual({ at: 25, insert: "      " });
  });

  it("adds lines below the end of the chart", () => {
    expect(padToPoint(chart, 5, 3)).toStrictEqual({
      at: 32,
      insert: "\n\n   ",
    });
  });

  it("rounds to the nearest space", () => {
    expect(padToPoint(chart, 0, 2.6)).toStrictEqual({ at: 7, insert: "   " });
  });

  it("leaves a click inside the text alone", () => {
    expect(padToPoint(chart, 1, 0.4)).toBeNull();
  });
});

describe(tabbedLineWidth, () => {
  it("advances a tab to the next stop", () => {
    // Courier at 9px a column, tab size 4: "AB\tC" ends at column 5.
    expect(tabbedLineWidth([18, 9], 9, 4)).toBe(45);
  });

  it("skips a stop closer than half a space", () => {
    // Space 4px, tab stops every 16px: a 14.5px "W" is 1.5px from the first stop.
    expect(tabbedLineWidth([14.5, 10], 4, 4)).toBe(42);
  });
});
