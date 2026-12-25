import {
  isAwayFor,
  nextOpenPlan,
  plansTheyMayServe,
  plansUntilFree,
} from "@pcobooster/planning-center-models/person-availability";
import type {
  Blockout,
  PlanTime,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const ZONE = "America/Los_Angeles";

/** 2027 instants written as Pacific wall time. */
const pacific = (time: string) => new Date(`2027-${time}:00-08:00`);

const away = (startsAt: string, endsAt: string): Blockout => ({
  id: startsAt,
  startsAt: pacific(startsAt),
  endsAt: pacific(endsAt),
  timeZone: ZONE,
  reason: "",
  description: "",
  share: true,
});

const meets = (
  timeType: PlanTime["timeType"],
  startsAt: string,
  endsAt: string
): PlanTime => ({
  id: startsAt,
  name: "",
  timeType,
  startsAt: pacific(startsAt),
  endsAt: pacific(endsAt),
  teamReminders: [],
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});

describe(plansTheyMayServe, () => {
  it("drops whole days off, and asks for times only near other blockouts", () => {
    const plans = ["01-02", "01-10", "01-17", "02-07", "02-21"].map((day) => ({
      day,
      sortDate: pacific(`${day}T10:00`),
    }));
    const blockouts = [
      away("01-10T00:00", "01-10T23:59"),
      away("01-17T18:00", "01-17T21:00"),
      // Weeks away that start and end far from any plan.
      away("02-14T12:00", "03-20T12:00"),
    ];
    expect(
      plansTheyMayServe(
        plans,
        { blockouts, declinedDays: [] },
        pacific("01-01T08:00"),
        ZONE
      ).map(({ plan, needsTimes }) => [plan.day, needsTimes])
    ).toStrictEqual([
      ["01-02", false],
      ["01-17", true],
      ["02-07", false],
      ["02-21", true],
    ]);
  });
});

describe(isAwayFor, () => {
  const sunday = pacific("01-17T10:00");
  const morning = meets("service", "01-17T10:00", "01-17T11:30");

  it("leaves a morning service open to someone away that evening", () => {
    const evening = [away("01-17T18:00", "01-17T21:00")];
    expect([
      isAwayFor(sunday, [morning], evening, ZONE),
      isAwayFor(
        sunday,
        [morning, meets("service", "01-17T19:00", "01-17T20:00")],
        evening,
        ZONE
      ),
    ]).toStrictEqual([false, true]);
  });

  it("counts a later service day, but not a rehearsal on another day", () => {
    const monday = [away("01-18T00:00", "01-18T23:59")];
    expect([
      isAwayFor(
        sunday,
        [morning, meets("service", "01-18T19:00", "01-18T20:00")],
        monday,
        ZONE
      ),
      isAwayFor(
        sunday,
        [morning, meets("rehearsal", "01-18T19:00", "01-18T20:00")],
        monday,
        ZONE
      ),
    ]).toStrictEqual([true, false]);
  });
});

/** The day of the next plan someone is free for, with each plan's times as given. */
const nextDay = (
  plans: Record<string, readonly PlanTime[] | undefined>,
  blockouts: readonly Blockout[],
  declinedDays: readonly string[] = []
) => {
  const possible = plansUntilFree(
    plansTheyMayServe(
      Object.keys(plans).map((day) => ({
        day,
        sortDate: pacific(`${day}T18:00`),
      })),
      { blockouts, declinedDays },
      pacific("01-02T08:00"),
      ZONE
    )
  );
  const next = nextOpenPlan(
    possible.map((entry) => ({ ...entry, times: plans[entry.plan.day] })),
    blockouts,
    ZONE
  );
  return next === undefined || next === null ? next : next.day;
};

describe(nextOpenPlan, () => {
  it("skips plans already past, whole days away, and days they declined", () => {
    // 6:00 PM Pacific is the next day in UTC.
    expect(
      nextDay(
        {
          "01-17": undefined,
          "01-10": undefined,
          "01-09": undefined,
          "01-03": undefined,
          "01-01": undefined,
        },
        [away("01-02T00:00", "01-03T23:59")],
        ["2027-01-09"]
      )
    ).toBe("01-10");
  });

  it("offers a day they are only away for part of, once its times are read", () => {
    const evening = [meets("service", "01-10T18:00", "01-10T19:30")];
    const later = { "01-31": undefined };
    const morningAway = [away("01-10T08:00", "01-10T12:00")];
    expect([
      nextDay({ "01-10": evening, ...later }, morningAway),
      nextDay({ "01-10": undefined, ...later }, morningAway),
      nextDay({ "01-10": evening, ...later }, [
        away("01-10T17:00", "01-10T21:00"),
      ]),
      nextDay({ "01-10": evening }, [away("01-10T17:00", "01-10T21:00")]),
    ]).toStrictEqual(["01-10", undefined, "01-31", null]);
  });
});
