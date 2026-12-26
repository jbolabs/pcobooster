import {
  groupRankingReasons,
  preferenceConflicts,
} from "@pcobooster/planning-center-models/ranking-reasons";
import { describeTiredness } from "@pcobooster/planning-center-models/tiredness";
import { describe, expect, it } from "vitest";

describe(groupRankingReasons, () => {
  it("sorts the days behind a tiredness score by what they are", () => {
    const reasons = describeTiredness([
      { offset: -7, kind: "service" },
      { offset: -10, kind: "rehearsal" },
      { offset: 0, kind: "service" },
      { offset: 7, kind: "service" },
      { offset: 11, kind: "rehearsal" },
    ]);

    expect(
      groupRankingReasons(reasons).map(({ kind, text }) => [kind, text])
    ).toStrictEqual([
      ["history", "Served 1 day in the 4 weeks before"],
      ["rehearsal", "Rehearsed 1 other day in the 4 weeks before"],
      ["service", "On another plan that day"],
      ["service", "Serving 1 day in the 4 weeks after"],
      ["rehearsal", "Rehearsing 1 other day in the 4 weeks after"],
    ]);
  });

  it("marks someone with nothing scheduled as fresh", () => {
    expect(groupRankingReasons(describeTiredness([]))).toStrictEqual([
      {
        kind: "fresh",
        text: "Nothing scheduled in the 4 weeks before or after",
        adjustments: [],
      },
    ]);
  });

  it("keeps unrecognized lines as notes", () => {
    expect(groupRankingReasons(["Something new"])).toStrictEqual([
      { kind: "note", text: "Something new", adjustments: [] },
    ]);
  });

  it("gives Planning Center preferences their own facts with their adjustments", () => {
    expect(
      groupRankingReasons([
        "Served 1 day in the 4 weeks before",
        "Prefers to serve every other week",
        "Ranked lower: served 7 days before",
        "At most 2 plans a month; this plan fits",
        "Marked Unavailable for this position in Planning Center",
        "Ranked lower: asked not to be scheduled here",
      ])
    ).toStrictEqual([
      {
        kind: "history",
        text: "Served 1 day in the 4 weeks before",
        adjustments: [],
      },
      {
        kind: "preference",
        text: "Prefers to serve every other week",
        adjustments: ["Ranked lower: served 7 days before"],
      },
      {
        kind: "preference",
        text: "At most 2 plans a month; this plan fits",
        adjustments: [],
      },
      {
        kind: "preference",
        text: "Marked Unavailable for this position in Planning Center",
        adjustments: ["Ranked lower: asked not to be scheduled here"],
      },
    ]);
  });
});

describe(preferenceConflicts, () => {
  it("keeps only the preferences this plan goes against, in short form", () => {
    expect(
      preferenceConflicts([
        "Served 1 day in the 4 weeks before",
        "Prefers to serve every other week",
        "Ranked lower: served 7 days before",
        "At most 2 plans a month; this plan fits",
        "Marked Unavailable for this position in Planning Center",
        "Ranked lower: asked not to be scheduled here",
        "At most 1 plan a day",
        "Ranked lower: already on 1 other plan that day",
      ])
    ).toStrictEqual([
      "Prefers every other week",
      "Marked Unavailable for this position",
      "At most 1 a day",
    ]);
  });
});
