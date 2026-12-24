import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import {
  filledRosterSeats,
  findFirstPosition,
  findNextOpenPosition,
  openRosterSeats,
} from "@/lib/schedule/open-positions";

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

describe(findNextOpenPosition, () => {
  it("starts at the first open position when nothing is selected", () => {
    expect(findNextOpenPosition(groups, null)?.positionId).toBe("cam1");
  });

  it("skips filled positions and crosses into the next team", () => {
    expect(
      findNextOpenPosition(groups, { teamId: "av", positionId: "cam1" })
    ).toStrictEqual({
      teamId: "band",
      teamName: "Band",
      positionId: "drums",
      positionName: "Drums",
      source: undefined,
    });
  });

  it("wraps past the end of the list", () => {
    expect(
      findNextOpenPosition(groups, { teamId: "band", positionId: "drums" })
        ?.positionId
    ).toBe("cam1");
  });

  it("never returns the current position", () => {
    const single: TeamPositionGroup[] = [
      {
        teamId: "av",
        teamName: "Audio/Visual",
        positions: [
          { id: "cam1", name: "Camera 1", teamId: "av", neededCount: 1 },
        ],
      },
    ];
    expect(
      findNextOpenPosition(single, { teamId: "av", positionId: "cam1" })
    ).toBeNull();
  });

  it("returns null when everything is filled", () => {
    expect(findNextOpenPosition([], null)).toBeNull();
  });
});

describe(findFirstPosition, () => {
  it("returns the first position even when it is filled", () => {
    expect(
      findFirstPosition([
        { teamId: "empty", teamName: "Empty", positions: [] },
        {
          teamId: "av",
          teamName: "Audio/Visual",
          positions: [{ id: "sound", name: "Sound", teamId: "av" }],
        },
      ])?.positionId
    ).toBe("sound");
  });

  it("returns null without positions", () => {
    expect(findFirstPosition([])).toBeNull();
  });
});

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
