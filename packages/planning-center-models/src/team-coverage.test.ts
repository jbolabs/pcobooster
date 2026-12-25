import {
  computeTeamCoverage,
  describePositionDepth,
  describePositionPerson,
  describeTeamCoverage,
} from "@pcobooster/planning-center-models/team-coverage";
import { describe, expect, it } from "vitest";

const TODAY = "2026-10-10";

const row = (id: string, served: Record<string, string>, teamId = "band") => ({
  person: { id },
  member: {
    servedPositions: Object.entries(served).map(
      ([positionName, lastServedOn]) => ({ teamId, positionName, lastServedOn })
    ),
  },
});

const position = (name: string, personIds: readonly string[]) => ({
  id: name.toLowerCase(),
  name,
  filledByTags: false,
  people: personIds.map((personId) => ({ personId, assignedOn: "2026-01-04" })),
});

const summarize = (coverage: ReturnType<typeof computeTeamCoverage>) =>
  coverage.map(({ name, depth, people }) => [
    name,
    depth,
    people.map(
      ({ person, active }) => `${person.id}${active ? "" : " (not lately)"}`
    ),
  ]);

describe(computeTeamCoverage, () => {
  it("counts only people who served the position lately, thinnest first", () => {
    const coverage = computeTeamCoverage(
      "band",
      [
        position("Strings", ["ana"]),
        position("Keys", ["ana", "ben"]),
        position("Bass", ["ben", "cal"]),
      ],
      [
        // Jul 12 is exactly 90 days before Oct 10; Jul 11 is one day too long ago.
        row("ana", { Keys: "2026-07-12" }),
        row("ben", { keys: "2026-10-04", Bass: "2026-07-11" }),
        row("cal", { Bass: "2026-09-27" }),
      ],
      TODAY
    );
    expect(summarize(coverage)).toStrictEqual([
      ["Bass", "single", ["cal", "ben (not lately)"]],
      ["Keys", "covered", ["ben", "ana"]],
      ["Strings", "idle", ["ana (not lately)"]],
    ]);
    expect(describeTeamCoverage(coverage)).toBe(
      "1 of 2 positions rests on one person."
    );
    expect(coverage.map(describePositionDepth)).toStrictEqual([
      "1 of 2 served lately",
      "2 people",
      "Not served lately",
    ]);
    expect(coverage[0]?.people.map(describePositionPerson)).toStrictEqual([
      "Last in this position Sep 27",
      "Last in this position Jul 11",
    ]);
  });

  it("counts someone who served without being assigned, on this team only", () => {
    const coverage = computeTeamCoverage(
      "band",
      [position("Drums", ["ana"])],
      [
        row("ana", { Drums: "2026-10-04" }),
        row("sub", { Drums: "2026-10-04" }),
        row("other", { Drums: "2026-10-04" }, "youth-band"),
      ],
      TODAY
    );
    expect(summarize(coverage)).toStrictEqual([
      ["Drums", "covered", ["ana", "sub"]],
    ]);
  });

  it("waits for every schedule before judging a position", () => {
    const coverage = computeTeamCoverage(
      "band",
      [position("Drums", ["ana"])],
      [
        row("ana", { Drums: "2026-10-04" }),
        { person: { id: "ben" }, member: null },
      ],
      TODAY
    );
    expect(summarize(coverage)).toStrictEqual([["Drums", "loading", ["ana"]]]);
  });
});
