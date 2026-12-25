import { describe, expect, it } from "vitest";

import { earlierPlaysOf } from "./earlier-plays";

const plays = (dates: readonly string[], truncated = false) => ({
  entries: dates.map((date) => ({ sortDate: new Date(date) })),
  truncated,
});

describe(earlierPlaysOf, () => {
  it("finds the last play before the plan's own day, where the church is", () => {
    const earlier = earlierPlaysOf(
      new Map([
        // Saturday evening in Los Angeles is already Sunday in UTC.
        ["sung", plays(["2026-10-04T17:00:00Z", "2026-10-04T01:00:00Z"])],
        ["same-day", plays(["2026-10-05T01:00:00Z", "2026-10-04T17:00:00Z"])],
        ["later", plays(["2026-10-11T17:00:00Z"])],
        ["unknown", plays(["2026-10-11T17:00:00Z"], true)],
      ]),
      new Date("2026-10-04T17:00:00Z"),
      "America/Los_Angeles"
    );
    expect([...earlier]).toStrictEqual([
      ["sung", new Date("2026-10-04T01:00:00Z")],
      ["same-day", null],
      ["later", null],
    ]);
  });
});
