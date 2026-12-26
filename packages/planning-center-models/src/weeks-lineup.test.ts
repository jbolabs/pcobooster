import { scoreCandidates } from "@pcobooster/planning-center-models/candidate-scoring";
import type {
  PersonWithAvailability,
  ServiceHistoryItem,
} from "@pcobooster/planning-center-models/types";
import {
  repeatWeeks,
  suggestWeeks,
  weeksChoices,
} from "@pcobooster/planning-center-models/weeks-lineup";
import type { PlanSeats } from "@pcobooster/planning-center-models/weeks-lineup";
import { describe, expect, it } from "vitest";

const TIME_ZONE = "America/Los_Angeles";
const SUNDAYS = ["2026-11-01", "2026-11-08", "2026-11-15", "2026-11-22"];
const sundayAt = (day: string) => new Date(`${day}T18:00:00Z`);

const served = (day: string): ServiceHistoryItem => ({
  id: `past-${day}`,
  sourceScheduleId: `past-${day}`,
  planId: `past-${day}`,
  date: sundayAt(day),
  teamPositionName: "Drums",
  status: "C",
  timeType: "service",
});

/** Four Sundays that each need a drummer, with the same people to choose from. */
const drumWeeks = (
  people: Record<string, ServiceHistoryItem[]>,
  blocked: Record<string, string[]> = {}
): PlanSeats[] =>
  SUNDAYS.map((day) => {
    const date = sundayAt(day);
    const roster = Object.entries(people).map(
      ([id, serviceHistory]): PersonWithAvailability => ({
        id,
        firstName: id,
        lastName: "Test",
        fullName: `${id} Test`,
        photoUrl: null,
        photoThumbnailUrl: null,
        archived: false,
        positions: [],
        availability: blocked[id]?.includes(day) ? "blocked" : "available",
        serviceHistory,
      })
    );
    scoreCandidates(roster, date, TIME_ZONE, { planId: day });
    return {
      planId: day,
      date,
      seats: [
        {
          key: day,
          teamId: "band",
          teamName: "Band",
          positionName: "Drums",
          people: roster,
          slotTimePreferenceOptionId: null,
        },
      ],
    };
  });

describe(suggestWeeks, () => {
  it("alternates two equally rested people instead of giving one every week", () => {
    const lineup = suggestWeeks(drumWeeks({ Ana: [], Ben: [] }), TIME_ZONE);

    const weeksOf = (id: string) =>
      [...lineup.values()].filter((personId) => personId === id).length;
    expect([weeksOf("Ana"), weeksOf("Ben")]).toStrictEqual([2, 2]);
  });

  it("starts with whoever rested before these weeks", () => {
    const lineup = suggestWeeks(
      drumWeeks({
        Ana: [served("2026-10-18"), served("2026-10-25")],
        Ben: [],
      }),
      TIME_ZONE
    );

    expect(lineup.get("2026-11-01")).toBe("Ben");
  });

  it("covers a blocked week with the only person free", () => {
    const lineup = suggestWeeks(
      drumWeeks({ Ana: [], Ben: [] }, { Ben: ["2026-11-08", "2026-11-22"] }),
      TIME_ZONE
    );

    expect([...lineup]).toStrictEqual([
      ["2026-11-01", "Ben"],
      ["2026-11-08", "Ana"],
      ["2026-11-15", "Ben"],
      ["2026-11-22", "Ana"],
    ]);
  });
});

describe(weeksChoices, () => {
  it("counts the other weeks someone is suggested for in how tired they are", () => {
    const plans = drumWeeks({ Ana: [] });
    const choices = weeksChoices(
      plans,
      new Map([
        ["2026-11-01", "Ana"],
        ["2026-11-08", "Ana"],
      ]),
      TIME_ZONE
    );

    // A service last week weighs 1 of the 4.2 that serving every week adds up to.
    expect(choices.get("2026-11-08")?.[0]?.tiredness).toBe(24);
    // Two weeks and one week before: 1.8 of 4.2.
    expect(choices.get("2026-11-15")?.[0]?.tiredness).toBe(43);
  });
});

/** Who had the drums on each Sunday's earlier plan. */
const had = (seats: Record<string, string>) =>
  new Map(
    Object.entries(seats).map(([day, id]) => [day, { id, name: `${id} Test` }])
  );

describe(repeatWeeks, () => {
  it("gives everyone their turn back, however tired it makes them", () => {
    const lineup = repeatWeeks(
      drumWeeks({ Ana: [served("2026-10-25")], Ben: [], Cy: [] }),
      had({
        "2026-11-01": "Ana",
        "2026-11-08": "Ben",
        "2026-11-15": "Ana",
        "2026-11-22": "Ben",
      }),
      TIME_ZONE
    );

    expect([...lineup.values()]).toStrictEqual(["Ana", "Ben", "Ana", "Ben"]);
  });

  it("covers someone who is away with whoever the other turns tire least", () => {
    const lineup = repeatWeeks(
      drumWeeks({ Ana: [], Ben: [], Cy: [] }, { Ana: ["2026-11-01"] }),
      had({
        "2026-11-01": "Ana",
        "2026-11-08": "Ben",
        "2026-11-15": "Ana",
        "2026-11-22": "Ben",
      }),
      TIME_ZONE
    );

    // Ben comes first by name, but has two turns of his own ahead.
    expect(lineup.get("2026-11-01")).toBe("Cy");
  });
});
