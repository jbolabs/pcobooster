import { describe, expect, it } from "vitest";

import { weekDateLabels } from "./week-date-labels";

describe(weekDateLabels, () => {
  it("adds the time only to plans that share a day in the church’s zone", () => {
    expect(
      weekDateLabels(
        [
          "2026-12-27T17:00:00.000Z",
          // Sunday evening in Los Angeles, already Monday in UTC.
          "2026-12-28T02:30:00.000Z",
          "2026-12-28T18:00:00.000Z",
        ],
        "America/Los_Angeles"
      )
    ).toStrictEqual([
      "Sun, Dec 27, 9:00 AM",
      "Sun, Dec 27, 6:30 PM",
      "Mon, Dec 28",
    ]);
  });
});
