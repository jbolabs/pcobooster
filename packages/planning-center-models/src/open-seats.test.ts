import {
  filledRosterSeats,
  openRosterSeats,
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
