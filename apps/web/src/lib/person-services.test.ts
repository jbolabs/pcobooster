import type {
  PeopleDashboardMonth,
  PeopleDashboardMonthDay,
} from "@pcobooster/contracts/http/people-schemas";
import { blockoutEffects } from "@pcobooster/planning-center-models/my-schedule";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import {
  monthsOfSpan,
  servicesInMonth,
  servingElsewhere,
  spotsOf,
} from "./person-services";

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

const servesOn = (
  day: number,
  serviceTypeId: string,
  serviceTypeName: string
) => ({
  day,
  kind: "service" as const,
  serviceTypeName,
  planUrl: `/services/${serviceTypeId}/plans/${day}/lineup`,
});

describe(servingElsewhere, () => {
  it("names the other service types by day, once each, without rehearsals", () => {
    const services = servicesInMonth(
      january,
      [
        { ...servesOn(9, "youth", "Youth"), kind: "rehearsal" },
        servesOn(10, "sunday", "Sunday"),
        servesOn(10, "youth", "Youth"),
        { ...servesOn(10, "youth", "Youth"), positionName: "Drums" },
        servesOn(17, "sunday", "Sunday"),
      ],
      "Pacific/Auckland"
    );
    expect([
      ...servingElsewhere(services, "sunday", "Pacific/Auckland"),
    ]).toStrictEqual([["2027-01-10", ["Youth"]]]);
  });
});

const position = (
  id: string,
  people: Pick<TeamPosition, "filledPeople" | "declinedPeople">
): TeamPosition => ({ id, name: id, teamId: "band", ...people });

const holds = (planPersonId: string, personId: string) => ({
  id: planPersonId,
  planPersonId,
  personId,
  name: personId,
  status: "confirmed" as const,
  rawStatus: "C",
  notification: null,
});

const declined = (planPersonId: string, personId: string) => ({
  planPersonId,
  personId,
  name: personId,
  photoThumbnailUrl: null,
  reason: null,
});

describe(spotsOf, () => {
  it("finds what they hold and what they declined, and leaves everyone else’s", () => {
    const spots = spotsOf(
      [
        {
          teamId: "band",
          teamName: "Band",
          positions: [
            position("keys", {
              filledPeople: [holds("pp1", "sam"), holds("pp2", "ana")],
            }),
            position("alto", { declinedPeople: [declined("pp3", "ana")] }),
            position("bass", {
              filledPeople: [holds("pp4", "sam")],
              declinedPeople: [declined("pp5", "lee")],
            }),
          ],
        },
      ],
      "ana"
    );
    expect(
      spots.map(({ position: { id }, planPersonId }) => [id, planPersonId])
    ).toStrictEqual([
      ["keys", "pp2"],
      ["alto", null],
    ]);
  });
});
