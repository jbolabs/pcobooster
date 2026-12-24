import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import { describe, expect, it } from "vitest";

import type { PeopleDashboardRow } from "@/lib/people-dashboard";
import { computeTeamCoverage, describeTeamCoverage } from "@/lib/team-coverage";

const TODAY = "2026-10-10";

const row = (
  id: string,
  served: Record<string, string>,
  teamId = "band"
): PeopleDashboardRow => {
  const member: PeopleDashboardPerson = {
    id,
    name: id,
    initials: id,
    photoThumbnailUrl: null,
    teams: ["Band"],
    rhythm: {
      lastServedOn: null,
      nextServingOn: null,
      servedDays30: 0,
      servedDays90: 0,
      servedDays180: 0,
      upcomingDays30: 0,
      typicalGapDays: null,
      requests180: 0,
      declined180: 0,
      pendingUpcoming: 0,
      nextPendingOn: null,
      declinedAhead: [],
    },
    roles: [],
    servedPositions: Object.entries(served).map(
      ([positionName, lastServedOn]) => ({ teamId, positionName, lastServedOn })
    ),
    tirednessDays: [],
    monthDays: [],
  };
  return { person: member, member, loading: false };
};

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
    const { person } = row("ben", {});
    const coverage = computeTeamCoverage(
      "band",
      [position("Drums", ["ana"])],
      [
        row("ana", { Drums: "2026-10-04" }),
        { person, member: null, loading: true },
      ],
      TODAY
    );
    expect(summarize(coverage)).toStrictEqual([["Drums", "loading", ["ana"]]]);
  });
});
