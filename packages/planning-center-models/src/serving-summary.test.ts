import { describe, expect, it } from "vitest";

import {
  describeCadence,
  describeLastServed,
  describeNextServing,
} from "./serving-summary";

const nothing = {
  lastServedOn: null,
  nextServingOn: null,
  nextPendingOn: null,
  typicalGapDays: null,
};

describe("What stands behind someone's serving numbers", () => {
  it("names a usual gap in weeks", () => {
    expect([5, 14, 29].map(describeCadence)).toStrictEqual([
      "every week",
      "every 2 weeks",
      "about monthly",
    ]);
  });

  it("says when they last served and how often they usually do", () => {
    expect(
      describeLastServed({
        ...nothing,
        lastServedOn: "2026-07-12",
        typicalGapDays: 14,
      })
    ).toStrictEqual(["Last Jul 12", "Usually every 2 weeks"]);
    expect(
      describeLastServed({ ...nothing, lastServedOn: "2026-07-12" })
    ).toStrictEqual(["Last Jul 12"]);
    expect(describeLastServed(nothing)).toStrictEqual(["Not in 6 months"]);
  });

  it("says when they serve next and what they haven’t answered", () => {
    expect(
      describeNextServing({ ...nothing, nextServingOn: "2026-07-26" })
    ).toStrictEqual(["Next Jul 26"]);
    expect(
      describeNextServing({
        ...nothing,
        nextServingOn: "2026-07-26",
        nextPendingOn: "2026-07-26",
      })
    ).toStrictEqual(["Next Jul 26, pending"]);
    expect(
      describeNextServing({
        ...nothing,
        nextServingOn: "2026-07-26",
        nextPendingOn: "2026-08-09",
      })
    ).toStrictEqual(["Next Jul 26", "Aug 9 pending"]);
    expect(describeNextServing(nothing)).toStrictEqual([]);
  });
});
