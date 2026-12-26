import { scarceCover } from "@pcobooster/planning-center-models/scarce-cover";
import type { PositionRoster } from "@pcobooster/planning-center-models/scarce-cover";
import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const drums: TeamPosition = {
  id: "drums",
  name: "Drums",
  teamId: "band",
  neededCount: 1,
};

const groupsWith = (...positions: TeamPosition[]): TeamPositionGroup[] => [
  { teamId: "band", teamName: "Band", positions },
];

const roster = (...ids: string[]) => ({
  id: "drums",
  filledByTags: false,
  people: ids.map((personId) => ({ personId })),
});

const withoutPriya = new Set(["esther", "naomi"]);

const scheduled = (personId: string, on: string): TeamPosition => ({
  id: on,
  name: on,
  teamId: "band",
  filledPeople: [
    {
      id: personId,
      personId,
      planPersonId: `pp-${personId}`,
      name: personId,
      status: "confirmed",
      rawStatus: "C",
      notification: null,
    },
  ],
});

const threeDrummers = roster("esther", "naomi", "priya");

const coverFor = (neededCount: number, on: PositionRoster) => {
  const position = { ...drums, neededCount };
  return scarceCover(groupsWith(position), position, on, withoutPriya);
};

describe(scarceCover, () => {
  it("names the one person left once the others are away or already serving", () => {
    expect(
      scarceCover(
        groupsWith(drums, scheduled("naomi", "keys")),
        drums,
        roster("esther", "naomi", "priya"),
        withoutPriya
      )
    ).toStrictEqual(["esther"]);
  });

  it("finds nobody for a decline when the only other drummer is away", () => {
    const declined: TeamPosition = {
      ...drums,
      neededCount: 0,
      declinedPeople: [
        {
          planPersonId: "pp-1",
          personId: "esther",
          name: "Esther Kwan",
          photoThumbnailUrl: null,
          reason: null,
        },
      ],
    };
    expect(
      scarceCover(
        groupsWith(declined),
        declined,
        roster("esther", "priya"),
        withoutPriya
      )
    ).toStrictEqual([]);
  });

  it("counts two people for three spots, and stays quiet once there is a choice", () => {
    expect({
      three: coverFor(3, threeDrummers),
      two: coverFor(2, threeDrummers),
      one: coverFor(1, threeDrummers),
    }).toStrictEqual({
      three: ["esther", "naomi"],
      two: null,
      one: null,
    });
  });

  it("says nothing where the list of people isn’t everyone who could", () => {
    const estherAndPriya = roster("esther", "priya");
    expect({
      byName: coverFor(1, estherAndPriya),
      byTags: coverFor(1, { ...estherAndPriya, filledByTags: true }),
    }).toStrictEqual({
      byName: ["esther"],
      byTags: null,
    });
  });

  it("says nothing where few people is how it always is", () => {
    expect({
      nobodyAway: coverFor(1, roster("esther")),
      someoneAway: coverFor(1, roster("esther", "priya")),
    }).toStrictEqual({ nobodyAway: null, someoneAway: ["esther"] });
  });
});
