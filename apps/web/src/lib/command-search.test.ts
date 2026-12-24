import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import { describe, expect, it } from "vitest";

import {
  orderPlansFromToday,
  planSearchText,
  rankCommands,
  scoreCommand,
} from "@/lib/command-search";

const PACIFIC = "America/Los_Angeles";

const plan = (planId: string, sortDate: string): ServicePlanRow => ({
  serviceTypeId: "st-1",
  serviceTypeName: "Sunday Gathering",
  serviceTypeSequence: 0,
  planId,
  planTitle: "Deep Roots",
  seriesTitle: "Rooted",
  seriesId: null,
  sortDate: new Date(sortDate),
});

describe(scoreCommand, () => {
  it("ranks a name that starts with the search over one that only contains the words", () => {
    expect(scoreCommand({ label: "June Albright" }, "june al")).toBe(3);
    expect(scoreCommand({ label: "June Albright" }, "albright june")).toBe(2);
    expect(
      scoreCommand({ label: "June Albright", keywords: "Vocals" }, "vocals")
    ).toBe(1);
  });

  it("matches the starts of words, not their middles", () => {
    expect(scoreCommand({ label: "Joanna Reyes" }, "an")).toBe(0);
    expect(scoreCommand({ label: "Joanna Reyes" }, "rey")).toBe(2);
  });

  it("ignores accents, case, and apostrophes", () => {
    expect(scoreCommand({ label: "José O’Neil" }, "jose oneil")).toBe(3);
  });
});

describe(rankCommands, () => {
  it("lists the best matches first, up to the limit", () => {
    const names = ["Mary June", "June Park", "June Albright", "Sam Bell"];
    expect(
      rankCommands(names, (label) => ({ label }), "june", 2).map(
        ({ item }) => item
      )
    ).toStrictEqual(["June Park", "June Albright"]);
  });
});

describe(planSearchText, () => {
  // 9 PM Saturday in Los Angeles is already Sunday in UTC.
  const saturdayNight = plan("late", "2026-12-27T05:00:00.000Z");
  const now = new Date("2026-12-26T02:00:00.000Z");

  it.each(["dec 26", "12/26", "saturday", "tomorrow", "deep roots", "rooted"])(
    "finds a plan by %s",
    (query) => {
      expect(
        scoreCommand(planSearchText(saturdayNight, PACIFIC, now), query)
      ).toBe(1);
    }
  );

  it("does not find a late plan by its UTC day", () => {
    expect(
      scoreCommand(planSearchText(saturdayNight, PACIFIC, now), "dec 27")
    ).toBe(0);
  });
});

describe(orderPlansFromToday, () => {
  it("keeps a plan from earlier today upcoming and lists past plans latest first", () => {
    const { upcoming, past } = orderPlansFromToday(
      [
        plan("two-weeks-ago", "2026-12-13T17:00:00.000Z"),
        plan("last-week", "2026-12-20T17:00:00.000Z"),
        plan("this-morning", "2026-12-27T17:00:00.000Z"),
        plan("next-week", "2027-01-03T17:00:00.000Z"),
      ],
      PACIFIC,
      new Date("2026-12-28T03:00:00.000Z")
    );
    expect(upcoming.map((row) => row.planId)).toStrictEqual([
      "this-morning",
      "next-week",
    ]);
    expect(past.map((row) => row.planId)).toStrictEqual([
      "last-week",
      "two-weeks-ago",
    ]);
  });
});
