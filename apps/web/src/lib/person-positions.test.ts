import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import { positionsToGive, preferenceLabel } from "@/lib/person-positions";

const team = (
  teamId: string,
  teamName: string,
  positions: Record<string, string>
): TeamPositionGroup => ({
  teamId,
  teamName,
  positions: Object.entries(positions).map(([id, name]) => ({
    id,
    name,
    teamId,
    teamName,
    source: "team_position",
    neededCount: 0,
  })),
});

const groups = [
  team("1", "Band", { "11": "Drums", "12": "Keys" }),
  team("2", "Vocals", { "21": "Alto" }),
];

const namesGiven = (options: Partial<Parameters<typeof positionsToGive>[1]>) =>
  positionsToGive(groups, {
    heldIds: new Set(),
    canScheduleTeam: () => true,
    search: "",
    ...options,
  }).map(({ teamName, positions }) => [
    teamName,
    ...positions.map(({ name }) => name),
  ]);

describe(preferenceLabel, () => {
  it("says how often, naming the weeks they chose", () => {
    expect([
      preferenceLabel("Every other week", []),
      preferenceLabel("Choose Weeks", [3]),
      preferenceLabel("Choose Weeks", [5, 1, 3]),
      preferenceLabel(null, []),
    ]).toStrictEqual([
      "Every other week",
      "Week 3",
      "Weeks 1, 3 and 5",
      "Any time",
    ]);
  });
});

describe(positionsToGive, () => {
  it("leaves out the positions they have", () => {
    expect(namesGiven({ heldIds: new Set(["12", "21"]) })).toStrictEqual([
      ["Band", "Drums"],
    ]);
  });

  it("finds a position by its name or its team’s", () => {
    expect([
      namesGiven({ search: "dru" }),
      namesGiven({ search: "voc" }),
    ]).toStrictEqual([[["Band", "Drums"]], [["Vocals", "Alto"]]]);
  });

  it("offers only the teams the account may change", () => {
    expect(
      namesGiven({ canScheduleTeam: (teamId) => teamId === "2" })
    ).toStrictEqual([["Vocals", "Alto"]]);
  });
});
