import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import { describe, expect, it } from "vitest";

import { computeNewVolunteers, nextOpenPlan } from "@/lib/new-volunteers";

const TODAY = "2026-12-24";

const member = (
  id: string,
  servedDays180: number,
  nextServingOn: string | null = null
): PeopleDashboardPerson => ({
  id,
  name: id,
  initials: id,
  photoThumbnailUrl: null,
  teams: ["Band"],
  rhythm: {
    lastServedOn: null,
    nextServingOn,
    servedDays30: 0,
    servedDays90: 0,
    servedDays180,
    upcomingDays30: 0,
    typicalGapDays: null,
    requests180: 0,
    declined180: 0,
    pendingUpcoming: 0,
    nextPendingOn: null,
    declinedAhead: [],
  },
  roles: [],
  servedPositions: [],
  tirednessDays: [],
  monthDays: [],
});

const team = (
  id: string,
  positionName: string,
  assignedOn: Record<string, string | null>
) => ({
  team: { id, serviceTypeId: "sunday" },
  positions: [
    {
      id: positionName.toLowerCase(),
      name: positionName,
      filledByTags: false,
      people: Object.entries(assignedOn).map(([personId, day]) => ({
        personId,
        assignedOn: day,
      })),
    },
  ],
});

const plan = (id: string, sortDate: string) => ({
  id,
  sortDate: new Date(sortDate),
});

describe(computeNewVolunteers, () => {
  it("lists recent joiners who barely served, the longest waiting first", () => {
    const volunteers = computeNewVolunteers(
      [
        team("band", "Keys", {
          Waiting: "2026-10-04",
          Recent: "2026-12-06",
          Booked: "2026-10-01",
          Settled: "2026-11-01",
          // September 24 is 91 days before today.
          Veteran: "2026-09-24",
          Undated: null,
        }),
      ],
      [
        member("Recent", 0),
        member("Booked", 0, "2027-01-03"),
        member("Waiting", 2),
        member("Settled", 3),
        member("Veteran", 0),
        member("Undated", 0),
      ],
      TODAY
    );

    expect(
      volunteers.map(({ member: { name }, joinedOn, servedDays }) => [
        name,
        joinedOn,
        servedDays,
      ])
    ).toStrictEqual([
      ["Waiting", "2026-10-04", 2],
      ["Recent", "2026-12-06", 0],
      ["Booked", "2026-10-01", 0],
    ]);
  });

  it("goes by someone's first position, so a second one does not make them new again", () => {
    const volunteers = computeNewVolunteers(
      [
        team("band", "Keys", { Ana: "2026-12-01", Ben: "2026-12-01" }),
        team("vocals", "Alto", { Ana: "2024-02-01", Ben: "2026-11-01" }),
      ],
      [member("Ana", 0), member("Ben", 0)],
      TODAY
    );

    expect(
      volunteers.map(({ member: { name }, joinedOn, position }) => [
        name,
        joinedOn,
        position.name,
      ])
    ).toStrictEqual([["Ben", "2026-11-01", "Alto"]]);
  });
});

describe(nextOpenPlan, () => {
  it("skips plans already past, days they are away, and days they declined", () => {
    const next = nextOpenPlan(
      [
        plan("later", "2027-01-17T17:00:00Z"),
        // Sunday January 10, 9:00 AM Pacific.
        plan("open", "2027-01-10T17:00:00Z"),
        // Saturday January 2, 6:00 PM Pacific; January 3 in UTC.
        plan("declined", "2027-01-03T02:00:00Z"),
        // Sunday December 27, 6:00 PM Pacific; December 28 in UTC.
        plan("away", "2026-12-28T02:00:00Z"),
        plan("past", "2026-12-20T17:00:00Z"),
      ],
      {
        blockouts: [
          {
            id: "trip",
            reason: "Trip",
            description: "Trip",
            share: true,
            startsAt: new Date("2026-12-26T08:00:00Z"),
            endsAt: new Date("2026-12-28T07:59:00Z"),
          },
        ],
        declinedDays: ["2027-01-02"],
      },
      new Date("2026-12-24T18:00:00Z"),
      "America/Los_Angeles"
    );

    expect(next?.id).toBe("open");
  });
});
