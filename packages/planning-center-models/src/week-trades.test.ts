import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { tradeTeam } from "@pcobooster/planning-center-models/week-trades";
import type { TradedWeek } from "@pcobooster/planning-center-models/week-trades";
import { describe, expect, it } from "vitest";

const on = (id: string) => ({
  id,
  personId: id,
  planPersonId: `on-plan-${id}`,
  name: id,
  status: "confirmed" as const,
  rawStatus: "C",
  notification: null,
});

interface Spot {
  people?: string[];
  declined?: string[];
  open?: number;
  teamId?: string;
}

const week = (
  planId: string,
  spots: Record<string, Spot>,
  away: string[] = []
): TradedWeek => ({
  planId,
  dateKey: `2027-${planId}T18:00:00.000Z`,
  awayIds: new Set(away),
  groups: Object.entries(spots).map(
    ([
      name,
      { people = [], declined = [], open = 0, teamId = "band" },
    ]): TeamPositionGroup => ({
      teamId,
      teamName: teamId,
      positions: [
        {
          id: `${planId}-${name}`,
          teamId,
          name,
          neededCount: open,
          filledPeople: people.map(on),
          declinedPeople: declined.map((personId) => ({
            planPersonId: `declined-${personId}`,
            personId,
            name: personId,
            photoThumbnailUrl: null,
            reason: null,
          })),
        },
      ],
    })
  ),
});

const trade = (first: TradedWeek, second: TradedWeek) => {
  const { changes, staying } = tradeTeam("band", first, second);
  return {
    changes: changes.map(
      ({ from, to }) =>
        `${from.person.name} ${from.week.planId} to ${to.planId} ${to.position.name}, ${to.person?.name ?? "open"}`
    ),
    staying: staying.map(
      ({ place, reason }) =>
        `${place.person.name} ${place.week.planId}: ${reason}`
    ),
  };
};

describe(tradeTeam, () => {
  it("has people on the same position take each other's dates", () => {
    expect(
      trade(
        week("01-03", { Drums: { people: ["ana"] }, Keys: { people: ["bo"] } }),
        week("01-10", {
          "drums ": { people: ["cy"] },
          Keys: { people: ["di"] },
        })
      )
    ).toStrictEqual({
      changes: ["ana 01-03 to 01-10 drums , cy", "bo 01-03 to 01-10 Keys, di"],
      staying: [],
    });
  });

  it("puts whoever is left over on open spots, either way, and no further", () => {
    expect(
      trade(
        week("01-03", {
          Vocals: { people: ["ana", "bo", "cy"] },
          Bass: { open: 1 },
        }),
        week("01-10", {
          Vocals: { people: ["di"], open: 1 },
          Bass: { people: ["ed"] },
        })
      )
    ).toStrictEqual({
      changes: [
        "ana 01-03 to 01-10 Vocals, di",
        "bo 01-03 to 01-10 Vocals, open",
        "ed 01-10 to 01-03 Bass, open",
      ],
      staying: ["cy 01-03: full"],
    });
  });

  it("leaves whoever the other week can't have, and so whoever would take their spot", () => {
    expect(
      trade(
        week("01-03", {
          Drums: { people: ["away"] },
          Keys: { people: ["both"] },
          Bass: { people: ["said-no"] },
        }),
        week(
          "01-10",
          {
            Drums: { people: ["cy"] },
            Keys: { people: ["di"] },
            Bass: { declined: ["said-no"], open: 1 },
            Greeter: { people: ["both"], teamId: "hospitality" },
          },
          ["away"]
        )
      )
    ).toStrictEqual({
      changes: [],
      staying: [
        "away 01-03: away",
        "cy 01-10: full",
        "both 01-03: scheduled",
        "di 01-10: full",
        "said-no 01-03: declined",
      ],
    });
  });
});
