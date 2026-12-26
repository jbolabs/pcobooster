import { passedPreferences } from "@pcobooster/planning-center-models/passed-preferences";
import { describeSchedulePreference } from "@pcobooster/planning-center-models/scheduling-preferences";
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

describe(describeSchedulePreference, () => {
  it("says what someone asked for, in the words used when a week goes against it", () => {
    expect([
      describeSchedulePreference("Every other week", []),
      describeSchedulePreference("Once a month", []),
      describeSchedulePreference("Choose Weeks", [3, 1]),
      describeSchedulePreference("Choose Weeks", [2]),
      describeSchedulePreference("Unavailable", []),
    ]).toStrictEqual([
      "Prefers every other week",
      "Prefers once a month",
      "Prefers weeks 1 and 3 of the month",
      "Prefers week 2 of the month",
      "Marked Unavailable for this position",
    ]);
  });

  it("says nothing for someone who asked for nothing", () => {
    expect(
      ["Every week", "As often as needed", null].map(
        (preference) => describeSchedulePreference(preference, []) ?? "nothing"
      )
    ).toStrictEqual(["nothing", "nothing", "nothing"]);
  });
});
