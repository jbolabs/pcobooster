import { passedPreferences } from "@pcobooster/planning-center-models/passed-preferences";
import { describe, expect, it } from "vitest";

/** Sundays at 10:00 in Los Angeles. */
const sundays = (days: string[], schedulePreference: string | null) =>
  days.map((day) => ({
    planId: day,
    date: new Date(`${day}T18:00:00Z`),
    preferences: [{ schedulePreference, preferredWeeks: [1, 3] }],
  }));

const passed = (days: string[], schedulePreference: string | null) =>
  passedPreferences(sundays(days, schedulePreference), "America/Los_Angeles");

describe(passedPreferences, () => {
  it("says once that someone serves more often than they asked", () => {
    expect([
      passed(["2027-01-03", "2027-01-10", "2027-01-17"], "Every other week"),
      passed(["2027-01-03", "2027-01-17"], "Every other week"),
      passed(["2027-01-31", "2027-02-07"], "Once a month"),
      passed(["2027-01-03", "2027-01-31"], "Once a month"),
      passed(["2027-01-03", "2027-01-10"], "Every week"),
    ]).toStrictEqual([
      ["Prefers every other week"],
      [],
      [],
      ["Prefers once a month"],
      [],
    ]);
  });

  it("names the weeks of the month they chose, and a position they turned off", () => {
    expect([
      passed(["2027-01-10"], "Choose Weeks"),
      passed(["2027-01-17"], "Choose Weeks"),
      passed(["2027-01-10"], "Unavailable"),
    ]).toStrictEqual([
      ["Prefers weeks 1 and 3 of the month"],
      [],
      ["Marked Unavailable for this position"],
    ]);
  });
});
