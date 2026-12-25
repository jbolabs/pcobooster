import {
  chooseForSeat,
  keepEarlierTeam,
  secondSeatsOf,
  suggestablePeople,
  suggestLineup,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const person = (
  id: string,
  recommendationScore: number,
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
  recommendationScore,
  ...overrides,
});

const seatsOf = (seats: Record<string, PersonWithAvailability[]>) =>
  suggestablePeople(
    Object.entries(seats).map(([key, people]) => ({ key, people })),
    "plan-1"
  );

const earlier = (ids: Record<string, string>) =>
  new Map(
    Object.entries(ids).map(([key, id]) => [key, { id, name: `${id} Test` }])
  );

describe(suggestLineup, () => {
  it("fills every seat it can before looking for the best people", () => {
    // Ana ranks first for both, but is the only drummer.
    const lineup = suggestLineup(
      seatsOf({
        guitar: [person("Ana", 100), person("Ben", 20)],
        drums: [person("Ana", 100)],
      })
    );

    expect([...lineup]).toStrictEqual([
      ["guitar", "Ben"],
      ["drums", "Ana"],
    ]);
  });

  it("picks the best people overall, not seat by seat", () => {
    const lineup = suggestLineup(
      seatsOf({
        bass: [person("Ana", 90), person("Ben", 85)],
        keys: [person("Ana", 90), person("Cy", 10)],
      })
    );

    expect([...lineup]).toStrictEqual([
      ["bass", "Ben"],
      ["keys", "Ana"],
    ]);
  });

  it("gives two seats in a position to two people and leaves the rest open", () => {
    const vocals = [person("Ana", 50), person("Ben", 70)];
    const lineup = suggestLineup(
      seatsOf({ first: vocals, second: vocals, third: vocals, usher: [] })
    );

    expect({
      filled: [...lineup.values()].filter((id) => id !== null).toSorted(),
      usher: lineup.get("usher"),
      seats: lineup.size,
    }).toStrictEqual({ filled: ["Ana", "Ben"], usher: null, seats: 4 });
  });
});

describe(suggestablePeople, () => {
  it("leaves out anyone who can't or won't serve on this plan", () => {
    const people = [
      person("Free", 10),
      person("Blocked", 90, { availability: "blocked" }),
      person("Loading", 90, { availability: "unknown" }),
      person("Archived", 90, { archived: true }),
      person("Already on it", 90, {
        selectedPlanAssignmentLabels: ["Vocals - Alto"],
      }),
      person("Declined here", 90, { isDeclinedForSelectedPlanPosition: true }),
      person("Declined elsewhere", 90, {
        serviceHistory: [
          {
            id: "pp-1",
            sourceScheduleId: "pp-1",
            planId: "plan-1",
            date: new Date("2026-09-27T17:00:00Z"),
            teamPositionName: "Keys",
            status: "D",
          },
        ],
      }),
      person("Unavailable", 90, {
        schedulingPreferences: {
          schedulePreference: "Unavailable",
          preferredWeeks: [],
          timePreferenceOptionIds: [],
          maxPlansPerDay: null,
          maxPlansPerMonth: null,
        },
      }),
    ];

    expect(
      seatsOf({ guitar: people })
        .get("guitar")
        ?.map(({ id }) => id)
    ).toStrictEqual(["Free"]);
  });
});

describe(keepEarlierTeam, () => {
  it("keeps whoever is free and replaces the blocked with the best person left", () => {
    // Ana ranks first everywhere, but Ben had guitar and is free.
    const lineup = keepEarlierTeam(
      seatsOf({
        guitar: [person("Ana", 90), person("Ben", 40)],
        bass: [
          person("Cy", 95, { availability: "blocked" }),
          person("Ben", 80),
          person("Ana", 60),
        ],
      }),
      earlier({ guitar: "Ben", bass: "Cy" })
    );

    expect([...lineup]).toStrictEqual([
      ["guitar", "Ben"],
      ["bass", "Ana"],
    ]);
  });

  it("gives someone who had two seats both, and nobody else's", () => {
    const lineup = keepEarlierTeam(
      seatsOf({
        guitar: [person("Ana", 90)],
        vocals: [person("Ana", 90), person("Dee", 10)],
        keys: [person("Ana", 90), person("Dee", 10)],
      }),
      earlier({ guitar: "Ana", vocals: "Ana", keys: "Ben" })
    );

    expect([...lineup]).toStrictEqual([
      ["guitar", "Ana"],
      ["vocals", "Ana"],
      ["keys", "Dee"],
    ]);
  });

  it("keeps the second seat of someone already on the plan in their first", () => {
    const onLead = { selectedPlanAssignmentLabels: ["Band - Lead"] };
    const earlierTeam = new Map([
      ["guitar", { id: "Ana", name: "Ana Test", alsoOn: ["Lead"] }],
      ["drums", { id: "Ben", name: "Ben Test" }],
    ]);
    const seats = [
      {
        key: "guitar",
        people: [person("Ana", 10, onLead), person("Cy", 90, onLead)],
      },
      { key: "drums", people: [person("Ben", 90, onLead), person("Dee", 10)] },
    ];

    expect([
      ...keepEarlierTeam(
        suggestablePeople(seats, "plan-1", secondSeatsOf(earlierTeam)),
        earlierTeam
      ),
    ]).toStrictEqual([
      ["guitar", "Ana"],
      ["drums", "Dee"],
    ]);
  });
});

describe(chooseForSeat, () => {
  const suggestable = seatsOf({
    guitar: [person("Ana", 90), person("Ben", 80), person("Cy", 70)],
    bass: [person("Ben", 80), person("Ana", 60), person("Cy", 10)],
    drums: [person("Dee", 50)],
  });
  const lineup = suggestLineup(suggestable);

  it("moves someone from another seat and refills the one they left", () => {
    expect([
      ...chooseForSeat(lineup, suggestable, "guitar", "Ben"),
    ]).toStrictEqual([
      ["guitar", "Ben"],
      ["bass", "Ana"],
      ["drums", "Dee"],
    ]);
  });

  it("leaves only that seat open when nobody is chosen", () => {
    expect([
      ...chooseForSeat(lineup, suggestable, "guitar", null),
    ]).toStrictEqual([
      ["guitar", null],
      ["bass", "Ben"],
      ["drums", "Dee"],
    ]);
  });

  it("gives a seat back to someone who had both without moving them", () => {
    const both = seatsOf({
      guitar: [person("Ana", 90), person("Ben", 80)],
      vocals: [person("Ana", 90), person("Cy", 10)],
    });

    expect([
      ...chooseForSeat(
        new Map([
          ["guitar", "Ben"],
          ["vocals", "Ana"],
        ]),
        both,
        "guitar",
        "Ana",
        earlier({ guitar: "Ana", vocals: "Ana" })
      ),
    ]).toStrictEqual([
      ["guitar", "Ana"],
      ["vocals", "Ana"],
    ]);
  });
});
