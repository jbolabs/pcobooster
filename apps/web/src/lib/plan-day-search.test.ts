import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import { describe, expect, it } from "vitest";

import { planDaySearch, plansOnDay } from "@/lib/plan-day-search";

const PACIFIC = "America/Los_Angeles";
// Friday, December 25 in Los Angeles.
const NOW = new Date("2026-12-26T02:00:00.000Z");

const plan = (planId: string, sortDate: string): ServicePlanRow => ({
  serviceTypeId: "st-1",
  serviceTypeName: "Sunday Gathering",
  serviceTypeSequence: 0,
  planId,
  planTitle: "",
  seriesTitle: null,
  seriesId: null,
  sortDate: new Date(sortDate),
});

const UPCOMING = [
  // 9 PM Saturday in Los Angeles is already Sunday in UTC.
  plan("sat-night", "2026-12-27T05:00:00.000Z"),
  plan("sun-dec-27", "2026-12-27T18:00:00.000Z"),
  plan("jan-10-morning", "2027-01-10T18:00:00.000Z"),
  plan("jan-10-evening", "2027-01-11T02:00:00.000Z"),
];

const found = (query: string) => {
  const search = planDaySearch(query);
  return search === null
    ? null
    : {
        rest: search.rest,
        plans: plansOnDay(UPCOMING, search.day, PACIFIC, NOW).map(
          ({ planId }) => planId
        ),
      };
};

describe(planDaySearch, () => {
  it.each([
    "goodness jan 10",
    "Goodness January 10th",
    "goodness 1/10",
    "goodness 10 jan",
    "goodness, Sun, Jan 10",
    "jan 10 goodness",
    "add goodness to jan 10",
  ])("reads “%s” as something on January 10", (query) => {
    expect(found(query)).toStrictEqual({
      rest: "goodness",
      plans: ["jan-10-morning", "jan-10-evening"],
    });
  });

  it.each(["jan 10", "sunday", "goodness", "goodness jan", "psalm 23", ""])(
    "finds no day and thing in “%s”",
    (query) => {
      expect(planDaySearch(query)).toBeNull();
    }
  );

  it("keeps a song’s own words", () => {
    expect(planDaySearch("10,000 reasons 1/10")?.rest).toBe("10 000 reasons");
    expect(planDaySearch("sunday best jan 10")?.rest).toBe("sunday best");
  });
});

describe(plansOnDay, () => {
  it("takes a weekday as the next one with a plan", () => {
    expect(found("drums sunday")?.plans).toStrictEqual(["sun-dec-27"]);
  });

  it("goes by the church’s day", () => {
    expect(found("drums tomorrow")?.plans).toStrictEqual(["sat-night"]);
    expect(found("drums dec 26")?.plans).toStrictEqual(["sat-night"]);
  });

  it("finds nothing on a day without a plan", () => {
    expect(found("drums today")?.plans).toStrictEqual([]);
  });
});
