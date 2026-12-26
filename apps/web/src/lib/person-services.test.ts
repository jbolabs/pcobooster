import type {
  PeopleDashboardMonth,
  PeopleDashboardMonthDay,
} from "@pcobooster/contracts/http/people-schemas";
import { blockoutEffects } from "@pcobooster/planning-center-models/my-schedule";
import { describe, expect, it } from "vitest";

import { monthsOfSpan, servicesInMonth } from "./person-services";

describe(monthsOfSpan, () => {
  it("names every month from the first day to the last, across a new year", () => {
    expect(
      monthsOfSpan({ startDay: "2026-12-30", endDay: "2027-02-01" })
    ).toStrictEqual(["2026-12", "2027-01", "2027-02"]);
  });

  it("stops after a year when the last day is mistyped", () => {
    const months = monthsOfSpan({
      startDay: "2027-01-14",
      endDay: "9027-01-14",
    });
    expect([months.length, months.at(-1)]).toStrictEqual([12, "2027-12"]);
  });
});

const january: PeopleDashboardMonth = {
  label: "January 2027",
  year: 2027,
  monthIndex: 0,
  daysInMonth: 31,
  startsOnWeekday: 5,
};
const monthDays: PeopleDashboardMonthDay[] = [
  { day: 9, kind: "rehearsal", serviceTypeName: "Sunday", status: "U" },
  { day: 10, kind: "service", serviceTypeName: "Sunday", status: "U" },
  { day: 10, kind: "service", serviceTypeName: "Youth", status: "C" },
  { day: 17, kind: "service", serviceTypeName: "Sunday", status: "U" },
];

describe(servicesInMonth, () => {
  it("gives the requests a blocked day declines and the services it keeps", () => {
    const { declined, kept } = blockoutEffects(
      { startDay: "2027-01-09", endDay: "2027-01-10" },
      servicesInMonth(january, monthDays, "Pacific/Auckland"),
      "Pacific/Auckland"
    );
    expect(
      [declined, kept].map((services) =>
        services.map(({ serviceTypeName }) => serviceTypeName)
      )
    ).toStrictEqual([["Sunday"], ["Youth"]]);
  });
});
