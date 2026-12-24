import {
  scoreCandidates,
  sortPeopleForSelection,
} from "@pcobooster/planning-center-models/candidate-scoring";
import type {
  PersonWithAvailability,
  ServiceHistoryItem,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

/** Sunday September 27, 2026, 10:00 AM in Los Angeles. */
const PLAN_DATE = new Date("2026-09-27T17:00:00.000Z");
const ORG_TIME_ZONE = "America/Los_Angeles";

const service = (isoDate: string): ServiceHistoryItem => ({
  id: isoDate,
  sourceScheduleId: isoDate,
  planId: `plan-${isoDate}`,
  date: new Date(isoDate),
  teamPositionName: "Electric Guitar",
  status: "C",
  timeType: "service",
});

const person = (
  id: string,
  serviceHistory: ServiceHistoryItem[],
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
  isBlockedForDate: false,
  serviceHistory,
  ...overrides,
});

const rank = (people: PersonWithAvailability[]) => {
  scoreCandidates(people, PLAN_DATE, ORG_TIME_ZONE, { planId: "plan-sel" });
  sortPeopleForSelection(people);
  return people.map(({ id, tiredness }) => [id, tiredness]);
};

describe(scoreCandidates, () => {
  it("puts the least tired first", () => {
    const lastWeek = service("2026-09-20T17:00:00Z");
    const monthAgo = service("2026-08-30T17:00:00Z");

    expect(
      rank([
        person("Both", [lastWeek, monthAgo]),
        person("Recent", [lastWeek]),
        person("Rested", [monthAgo]),
        person("New", []),
      ])
    ).toStrictEqual([
      ["New", 0],
      ["Rested", 10],
      ["Recent", 24],
      ["Both", 33],
    ]);
  });

  it("gives someone the same tiredness whoever else is on the list", () => {
    const history = [service("2026-09-20T17:00:00Z")];
    const alone = [person("Avery", history)];
    const together = [person("Avery", history), person("New", [])];

    expect([rank(alone), rank(together)]).toStrictEqual([
      [["Avery", 24]],
      [
        ["New", 0],
        ["Avery", 24],
      ],
    ]);
  });

  it("ranks people lower when the plan goes against their Planning Center preferences", () => {
    const history = [service("2026-09-13T17:00:00Z")];
    const monthly = person("Avery", history, {
      schedulingPreferences: {
        schedulePreference: "Once a month",
        preferredWeeks: [],
        timePreferenceOptionIds: [],
        maxPlansPerDay: null,
        maxPlansPerMonth: null,
      },
    });
    const anytime = person("Quinn", history);

    expect(rank([monthly, anytime])).toStrictEqual([
      ["Quinn", 19],
      ["Avery", 19],
    ]);
    expect(monthly.recommendationReasoning).toStrictEqual([
      "Served 1 day in the 4 weeks before",
      "Prefers to serve once a month",
      "Ranked lower: already serving 1 other day in September 2026",
    ]);
  });
});
