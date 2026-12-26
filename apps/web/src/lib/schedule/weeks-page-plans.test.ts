import { describe, expect, it } from "vitest";

import {
  needsAnotherMonth,
  weeksPagePlans,
} from "@/lib/schedule/weeks-page-plans";

/** Fourteen Sundays from January 3 to April 4, 2027. */
const SUNDAYS = [
  "2027-01-03",
  "2027-01-10",
  "2027-01-17",
  "2027-01-24",
  "2027-01-31",
  "2027-02-07",
  "2027-02-14",
  "2027-02-21",
  "2027-02-28",
  "2027-03-07",
  "2027-03-14",
  "2027-03-21",
  "2027-03-28",
  "2027-04-04",
].map((day) => ({ day }));

const page = (from?: string) => {
  const { shown, earlier, later } = weeksPagePlans(SUNDAYS, from);
  return {
    first: shown[0]?.day,
    last: shown.at(-1)?.day,
    earlier: earlier === null ? "none" : (earlier.from ?? "today"),
    later: later?.from ?? "none",
  };
};

describe(weeksPagePlans, () => {
  it("steps through a quarter six weeks at a time and back to today", () => {
    expect([page(), page("2027-02-14"), page("2027-03-28")]).toStrictEqual([
      {
        first: "2027-01-03",
        last: "2027-02-07",
        earlier: "none",
        later: "2027-02-14",
      },
      {
        first: "2027-02-14",
        last: "2027-03-21",
        earlier: "today",
        later: "2027-03-28",
      },
      {
        first: "2027-03-28",
        last: "2027-04-04",
        earlier: "2027-02-14",
        later: "none",
      },
    ]);
  });

  it("starts at the next plan when that day has none any more", () => {
    expect(page("2027-02-10").first).toBe("2027-02-14");
  });

  it("shows the last weeks for a day after every plan", () => {
    expect(page("2028-01-01")).toStrictEqual({
      first: "2027-02-28",
      last: "2027-04-04",
      earlier: "2027-01-17",
      later: "none",
    });
  });
});

describe(needsAnotherMonth, () => {
  it("reads on until the weeks are full and one more is known", () => {
    const eight = SUNDAYS.slice(0, 8);
    expect({
      today: needsAnotherMonth(eight, undefined, []),
      sixWeeksOn: needsAnotherMonth(eight, "2027-02-14", []),
      onceRead: needsAnotherMonth(SUNDAYS, "2027-02-14", [6]),
    }).toStrictEqual({ today: false, sixWeeksOn: true, onceRead: false });
  });

  it("reads past one month without plans, and stops after two or a year", () => {
    const two = SUNDAYS.slice(0, 2);
    expect({
      one: needsAnotherMonth(two, undefined, [0]),
      two: needsAnotherMonth(two, undefined, [0, 0]),
      year: needsAnotherMonth(
        two,
        "2029-01-01",
        Array.from({ length: 12 }, () => 1)
      ),
    }).toStrictEqual({ one: true, two: false, year: false });
  });
});
