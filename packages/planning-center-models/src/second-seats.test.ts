import {
  alsoOn,
  choosePlanSeat,
  seatChoices,
  suggestPlanLineup,
} from "@pcobooster/planning-center-models/second-seats";
import type { PositionSeat } from "@pcobooster/planning-center-models/second-seats";
import type {
  PersonWithAvailability,
  ServiceHistoryItem,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const on = (
  planId: string,
  teamPositionName: string,
  overrides: Partial<ServiceHistoryItem> = {}
): ServiceHistoryItem => ({
  id: `${planId}-${teamPositionName}`,
  sourceScheduleId: `${planId}-${teamPositionName}`,
  planId,
  date: new Date("2026-11-01T18:00:00Z"),
  teamPositionName,
  status: "C",
  timeType: "service",
  ...overrides,
});

const person = (
  id: string,
  serviceHistory: ServiceHistoryItem[] = [],
  overrides: Partial<PersonWithAvailability> = {}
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
  recommendationScore: 50,
  serviceHistory,
  ...overrides,
});

const seat = (
  positionName: string,
  people: PersonWithAvailability[]
): PositionSeat => ({
  key: positionName,
  teamId: "band",
  teamName: "Band",
  positionName,
  people,
});

describe(suggestPlanLineup, () => {
  it("gives someone a second position they had together before, when nobody is free", () => {
    const ana = person("Ana", [on("nov-1", "Leader"), on("nov-1", "Keys")]);

    const lineup = suggestPlanLineup(
      [seat("Leader", [ana]), seat("Keys", [ana])],
      "dec-6"
    );

    expect([...lineup]).toStrictEqual([
      ["Leader", "Ana"],
      ["Keys", "Ana"],
    ]);
  });

  it("prefers someone free to a second position", () => {
    const ana = person("Ana", [on("nov-1", "Leader"), on("nov-1", "Keys")]);

    const lineup = suggestPlanLineup(
      [seat("Leader", [ana]), seat("Keys", [ana, person("Ben")])],
      "dec-6"
    );

    expect(lineup.get("Keys")).toBe("Ben");
  });

  it.each([
    ["on different plans", [on("nov-1", "Leader"), on("nov-8", "Keys")]],
    [
      "but declined one",
      [on("nov-1", "Leader"), on("nov-1", "Keys", { status: "D" })],
    ],
  ])("leaves a seat open when they had both %s", (_, history) => {
    const ana = person("Ana", history);

    const lineup = suggestPlanLineup(
      [seat("Leader", [ana]), seat("Keys", [ana])],
      "dec-6"
    );

    expect(new Set(lineup.values())).toStrictEqual(new Set(["Ana", null]));
  });

  it("never gives someone both seats of one position", () => {
    const ana = person("Ana", [on("nov-1", "Alto"), on("nov-1", "Alto")]);

    const lineup = suggestPlanLineup(
      [
        { ...seat("Alto", [ana]), key: "first" },
        { ...seat("Alto", [ana]), key: "second" },
      ],
      "dec-6"
    );

    expect(new Set(lineup.values())).toStrictEqual(new Set(["Ana", null]));
  });

  it("adds a third position only if they had all three on one plan", () => {
    const ana = person("Ana", [
      on("nov-1", "Sound"),
      on("nov-1", "Lyrics"),
      on("nov-8", "Sound"),
      on("nov-8", "Camera"),
    ]);

    const lineup = suggestPlanLineup(
      [seat("Sound", [ana]), seat("Lyrics", [ana]), seat("Camera", [ana])],
      "dec-6"
    );

    expect(
      [...lineup.values()].filter((personId) => personId === "Ana")
    ).toHaveLength(2);
  });
});

describe(seatChoices, () => {
  it("offers someone on the plan after everyone free, if they had both before", () => {
    const history = [
      // One read names the team, the other splits a position's own dash.
      on("nov-1", "Sound - PM", { teamName: "Band" }),
      on("nov-1", "AM", { teamName: "Sound" }),
    ];
    const onPlan = { selectedPlanAssignmentLabels: ["Band - Sound - AM"] };

    const choices = seatChoices(
      [
        seat("Sound - PM", [
          person("Ana", history, { ...onPlan, recommendationScore: 90 }),
          person("Ben"),
          person("Cy", [], onPlan),
        ]),
      ],
      "dec-6"
    );

    expect(choices.get("Sound - PM")?.map(({ id }) => id)).toStrictEqual([
      "Ben",
      "Ana",
    ]);
  });
});

describe(choosePlanSeat, () => {
  const ana = person("Ana", [on("nov-1", "Leader"), on("nov-1", "Keys")]);
  const choose = (keys: PersonWithAvailability[]) => {
    const seats = [seat("Leader", [ana]), seat("Keys", keys)];
    return [
      ...choosePlanSeat(
        new Map([
          ["Leader", null],
          ["Keys", "Ana"],
        ]),
        seatChoices(seats, "dec-6"),
        seats,
        "Leader",
        "Ana"
      ),
    ];
  };

  it("keeps both seats when nobody else is free for the first", () => {
    expect(choose([ana])).toStrictEqual([
      ["Leader", "Ana"],
      ["Keys", "Ana"],
    ]);
  });

  it("gives the first seat to someone free", () => {
    expect(choose([ana, person("Ben")])).toStrictEqual([
      ["Leader", "Ana"],
      ["Keys", "Ben"],
    ]);
  });
});

describe(alsoOn, () => {
  it("names each other position once, on the plan and in the lineup", () => {
    const ana = person("Ana", [], {
      selectedPlanAssignmentLabels: ["Band - Leader", "Band - Leader"],
    });

    expect(
      alsoOn(
        ana,
        "Keys",
        [seat("Keys", []), seat("Vocals", [])],
        new Map([
          ["Keys", "Ana"],
          ["Vocals", "Ana"],
        ])
      )
    ).toStrictEqual(["Leader", "Vocals"]);
  });
});
