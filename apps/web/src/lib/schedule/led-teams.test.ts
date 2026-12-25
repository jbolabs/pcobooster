import { describe, expect, it } from "vitest";

import { ledTeamsByServiceType } from "./led-teams";

const team = (id: string, serviceTypeId: string | null) => ({
  id,
  name: id,
  serviceTypeId,
  serviceTypeName: null,
  personIds: [],
});

describe(ledTeamsByServiceType, () => {
  it("groups the led teams by service type in the church’s order", () => {
    const sections = ledTeamsByServiceType(
      {
        ledTeamIds: ["midweek-sound", "sunday-sound", "sunday-band", "loose"],
        teams: [
          team("midweek-sound", "midweek"),
          team("sunday-band", "sunday"),
          team("sunday-kids", "sunday"),
          team("sunday-sound", "sunday"),
          team("youth-band", "youth"),
          team("loose", null),
        ],
      },
      [
        { id: "sunday", name: "Sunday", sequence: 0 },
        { id: "youth", name: "Youth", sequence: 1 },
        { id: "midweek", name: "Midweek", sequence: 2 },
      ]
    );

    expect(
      sections.map(({ serviceType, teamIds }) => [
        serviceType.name,
        [...teamIds],
      ])
    ).toStrictEqual([
      ["Sunday", ["sunday-band", "sunday-sound"]],
      ["Midweek", ["midweek-sound"]],
    ]);
  });
});
