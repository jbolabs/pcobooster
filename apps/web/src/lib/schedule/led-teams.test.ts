import { describe, expect, it } from "vitest";

import { hasNothingPlanned, ledTeamsByServiceType } from "./led-teams";

describe(ledTeamsByServiceType, () => {
  it("groups the led teams by service type in the church’s order", () => {
    const sections = ledTeamsByServiceType(
      [
        { id: "midweek-sound", serviceTypeId: "midweek" },
        { id: "sunday-band", serviceTypeId: "sunday" },
        { id: "sunday-sound", serviceTypeId: "sunday" },
        { id: "loose", serviceTypeId: null },
      ],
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

describe(hasNothingPlanned, () => {
  const led = new Set(["band"]);
  const keys = { id: "keys", name: "Keys", teamId: "band" };
  const week = (teamId: string, positions = [keys], current = true) => ({
    groups: [{ teamId, positions }],
    current,
  });

  it("is true with no plans, and when only other teams are on them", () => {
    expect(hasNothingPlanned([], led)).toBeTruthy();
    expect(
      hasNothingPlanned([week("hosts"), week("band", [])], led)
    ).toBeTruthy();
  });

  it("is false once a led team has a position on any week", () => {
    expect(hasNothingPlanned([week("hosts"), week("band")], led)).toBeFalsy();
  });

  it("is false while a week is loading, failed or a saved copy", () => {
    expect(
      hasNothingPlanned([{ groups: undefined, current: false }], led)
    ).toBeFalsy();
    expect(hasNothingPlanned([week("hosts", [keys], false)], led)).toBeFalsy();
  });
});
