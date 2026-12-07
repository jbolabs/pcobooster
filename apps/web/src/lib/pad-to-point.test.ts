import { describe, expect, it } from "vitest";

import { padToPoint } from "@/lib/pad-to-point";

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
