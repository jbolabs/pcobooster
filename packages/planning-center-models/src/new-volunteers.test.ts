import { computeNewVolunteers } from "@pcobooster/planning-center-models/new-volunteers";
import { describe, expect, it } from "vitest";

const TODAY = "2026-12-24";

const member = (
  id: string,
  servedDays180: number,
  nextServingOn: string | null = null
) => ({ id, name: id, rhythm: { nextServingOn, servedDays180 } });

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
