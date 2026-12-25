import {
  filledRosterSeats,
  openRosterSeats,
  positionsWithFewerOpen,
} from "@pcobooster/planning-center-models/open-seats";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const groups: TeamPositionGroup[] = [
  {
    teamId: "av",
    teamName: "Audio/Visual",
    positions: [
      { id: "cam1", name: "Camera 1", teamId: "av", neededCount: 1 },
      { id: "sound", name: "Sound", teamId: "av", neededCount: 0 },
    ],
  },
  {
    teamId: "band",
    teamName: "Band",
    positions: [
      { id: "keys", name: "Keys", teamId: "band" },
      { id: "drums", name: "Drums", teamId: "band", neededCount: 2 },
    ],
  },
];

describe(openRosterSeats, () => {
  it("lists one seat per person still needed, skipping positions without a roster", () => {
    const seats = openRosterSeats("plan-1", [
      ...groups,
      {
        teamId: "host",
        teamName: "Host",
        positions: [
          {
            id: "greeter",
            name: "Greeter",
            teamId: "host",
            neededCount: 1,
            source: "needed_position",
          },
        ],
      },
    ]);

    expect(
      seats.map(({ key, positionName }) => [key, positionName])
    ).toStrictEqual([
      ["plan-1:av:cam1:0", "Camera 1"],
      ["plan-1:band:drums:0", "Drums"],
      ["plan-1:band:drums:1", "Drums"],
    ]);
  });
});

const withDrumsOpen = (neededCount: number): TeamPositionGroup[] => [
  ...groups.slice(0, 1),
  {
    teamId: "band",
    teamName: "Band",
    positions: [{ id: "drums", name: "Drums", teamId: "band", neededCount }],
  },
];

describe(positionsWithFewerOpen, () => {
  const camera = { teamId: "av", positionId: "cam1", positionName: "Camera 1" };
  const drums = { teamId: "band", positionId: "drums", positionName: "Drums" };

  it("names a position once when only some of its slots came back", () => {
    expect(
      positionsWithFewerOpen(groups, withDrumsOpen(1), [camera, drums, drums])
    ).toStrictEqual(["Drums"]);
  });

  it("counts a position that is gone from the plan as having none open", () => {
    expect(
      positionsWithFewerOpen(groups, groups.slice(0, 1), [camera, drums])
    ).toStrictEqual(["Drums"]);
  });
});

const filled = (personId: string | null, name: string) => ({
  id: `pp-${name}`,
  planPersonId: `pp-${name}`,
  personId,
  name,
  status: "confirmed" as const,
  rawStatus: "C",
  notification: null,
});

describe(filledRosterSeats, () => {
  it("lists a seat for each person on the team, with who had it", () => {
    const seats = filledRosterSeats("plan-2", [
      {
        teamId: "band",
        teamName: "Band",
        positions: [
          {
            id: "vocals",
            name: "Vocals",
            teamId: "band",
            neededCount: 3,
            filledPeople: [filled("1", "Ana"), filled(null, "Guest")],
          },
          { id: "drums", name: "Drums", teamId: "band" },
        ],
      },
    ]);

    expect(seats.map(({ seat, person }) => [seat.key, person])).toStrictEqual([
      ["plan-2:band:vocals:0", { id: "1", name: "Ana" }],
      ["plan-2:band:vocals:1", null],
    ]);
  });
});
