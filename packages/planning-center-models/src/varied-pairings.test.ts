import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { varyPairings } from "@pcobooster/planning-center-models/varied-pairings";
import { describe, expect, it } from "vitest";

const person = (
  id: string,
  recommendationScore: number,
  plans: readonly string[],
  status = "C"
): PersonWithAvailability => ({
  id,
  firstName: id,
  lastName: "Test",
  fullName: `${id} Test`,
  photoUrl: null,
  photoThumbnailUrl: null,
  archived: false,
  positions: [],
  availability: "available",
  recommendationScore,
  serviceHistory: plans.map((planId) => ({
    id: `${id}-${planId}`,
    sourceScheduleId: `${id}-${planId}`,
    planId,
    date: new Date("2026-11-01T18:00:00Z"),
    teamPositionName: "Any",
    status,
    timeType: "service",
  })),
});

const BAND = new Map([
  ["drums", "band"],
  ["bass", "band"],
]);

const SUGGESTED = new Map([
  ["drums", "Ana"],
  ["bass", "Ben"],
]);

const varied = (
  bass: PersonWithAvailability[],
  teams: ReadonlyMap<string, string> = BAND
) => [
  ...varyPairings(
    SUGGESTED,
    new Map([
      ["drums", [person("Ana", 70, ["oct-4", "oct-11"])]],
      ["bass", bass],
    ]),
    teams
  ).values(),
];

const BEN = person("Ben", 72, ["oct-4", "oct-11"]);

describe(varyPairings, () => {
  it("picks someone about as rested who hasn't just served with the rest of the team", () => {
    expect(varied([BEN, person("Cy", 70, ["oct-18"])])).toStrictEqual([
      "Ana",
      "Cy",
    ]);
  });

  it("keeps the usual pairing when everyone else is clearly more tired", () => {
    expect(varied([BEN, person("Cy", 50, ["oct-18"])])).toStrictEqual([
      "Ana",
      "Ben",
    ]);
  });

  it("does not count people on other teams as serving together", () => {
    const teams = new Map([
      ["drums", "band"],
      ["bass", "production"],
    ]);
    expect(varied([BEN, person("Cy", 70, ["oct-18"])], teams)).toStrictEqual([
      "Ana",
      "Ben",
    ]);
  });

  it("does not count plans someone declined", () => {
    const declined = person("Ben", 72, ["oct-4", "oct-11"], "D");
    expect(varied([declined, person("Cy", 70, [])])).toStrictEqual([
      "Ana",
      "Ben",
    ]);
  });
});
