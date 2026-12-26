import {
  blockedTimesWindow,
  meetingTimes,
  peopleAway,
  serviceDays,
  timeAway,
} from "@pcobooster/planning-center-models/blocked-times";
import type { BlockedTime } from "@pcobooster/planning-center-models/blocked-times";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const ZONE = "America/Los_Angeles";
/** 9:00 on Sunday, January 3 in Los Angeles. */
const NINE = "2027-01-03T17:00:00Z";

const time = (
  id: string,
  startsAt: string,
  endsAt: string | null = null,
  timeType: PlanTime["timeType"] = "service"
): PlanTime => ({
  id,
  name: id,
  startsAt: new Date(startsAt),
  endsAt: endsAt === null ? null : new Date(endsAt),
  timeType,
  teamReminders: null,
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});

const blocked = (
  startsAt: string,
  endsAt: string,
  timeZone: string | null = ZONE
): BlockedTime => ({
  startsAt: new Date(startsAt),
  endsAt: new Date(endsAt),
  timeZone,
});

/** One service, 9:00 to 10:00. */
const sunday = {
  meetings: [time("service", NINE, "2027-01-03T18:00:00Z")],
  planDate: new Date(NINE),
  orgTimeZone: ZONE,
};

describe(serviceDays, () => {
  it("names each service's day in the organization's zone", () => {
    // 2 AM UTC on December 25 is 6 PM on December 24 in Los Angeles.
    expect([
      ...serviceDays(
        [
          time("eve", "2026-12-25T02:00:00Z"),
          time("day", "2026-12-25T18:00:00Z"),
        ],
        new Date("2026-12-25T02:00:00Z"),
        ZONE
      ),
    ]).toStrictEqual(["2026-12-24", "2026-12-25"]);
  });

  it("uses the plan's own date when it has only a rehearsal", () => {
    expect([
      ...serviceDays(
        [time("rehearsal", "2027-01-01T03:00:00Z", null, "rehearsal")],
        new Date(NINE),
        ZONE
      ),
    ]).toStrictEqual(["2027-01-03"]);
  });
});

describe(meetingTimes, () => {
  it("keeps services and the same day's rehearsals", () => {
    const thursday = time(
      "thursday",
      "2027-01-01T03:00:00Z",
      null,
      "rehearsal"
    );
    const early = time("early", "2027-01-03T15:30:00Z", null, "rehearsal");
    const meal = time("meal", "2027-01-03T20:00:00Z", null, "other");
    const service = time("service", NINE);
    expect(
      meetingTimes([thursday, early, service, meal], new Date(NINE), ZONE).map(
        ({ id }) => id
      )
    ).toStrictEqual(["early", "service"]);
  });
});

describe(timeAway, () => {
  it.each([
    ["the whole day", "2027-01-03T08:00:00Z", "2027-01-04T07:59:59Z", null],
    ["days around it", "2027-01-02T01:00:00Z", "2027-01-05T01:00:00Z", null],
    [
      "part of the day",
      "2027-01-03T16:00:00Z",
      "2027-01-03T20:00:00Z",
      "8:00 AM to 12:00 PM",
    ],
    [
      "until that morning",
      "2027-01-02T01:00:00Z",
      "2027-01-03T17:30:00Z",
      "until 9:30 AM",
    ],
    [
      "from mid-service",
      "2027-01-03T17:30:00Z",
      "2027-01-05T01:00:00Z",
      "from 9:30 AM",
    ],
  ])("says how much is blocked: %s", (_name, startsAt, endsAt, hours) => {
    expect(timeAway([blocked(startsAt, endsAt)], sunday)).toStrictEqual({
      hours,
    });
  });

  it("reads a whole day in the blockout's own zone", () => {
    expect(
      timeAway(
        [
          blocked(
            "2027-01-03T05:00:00Z",
            "2027-01-04T04:59:59Z",
            "America/New_York"
          ),
        ],
        sunday
      )
    ).toStrictEqual({ hours: null });
  });

  it("frees someone whose blocked hours only meet the service's edges", () => {
    const evening = blocked("2027-01-04T01:00:00Z", "2027-01-04T05:00:00Z");
    const before = blocked("2027-01-03T15:00:00Z", NINE);
    const after = blocked("2027-01-03T18:00:00Z", "2027-01-03T20:00:00Z");
    const during = blocked("2027-01-03T17:15:00Z", "2027-01-03T17:30:00Z");
    expect(
      [evening, before, after, during].map(
        (part) => timeAway([part], sunday) !== null
      )
    ).toStrictEqual([false, false, false, true]);
  });

  it("goes by the day when the plan has no times yet", () => {
    const evening = blocked("2027-01-04T01:00:00Z", "2027-01-04T05:00:00Z");
    const nextDay = blocked("2027-01-04T17:00:00Z", "2027-01-04T18:00:00Z");
    const noTimes = { ...sunday, meetings: [] };
    expect(timeAway([nextDay, evening], noTimes)).toStrictEqual({
      hours: "5:00 PM to 9:00 PM",
    });
    expect(timeAway([nextDay], noTimes)).toBeNull();
  });
});

describe(peopleAway, () => {
  it("lists who is away, in order, once each", () => {
    const people = [{ id: "ana" }, { id: "ben" }, { id: "cal" }];
    const allDay = blocked("2027-01-03T08:00:00Z", "2027-01-04T07:59:59Z");
    const morning = blocked("2027-01-03T16:00:00Z", "2027-01-03T20:00:00Z");
    expect(
      peopleAway(
        people,
        new Map([
          ["cal", [morning]],
          ["ana", [morning, allDay]],
        ]),
        sunday
      )
    ).toStrictEqual([
      { person: { id: "ana" }, away: { hours: null } },
      { person: { id: "cal" }, away: { hours: "8:00 AM to 12:00 PM" } },
    ]);
  });
});

describe(blockedTimesWindow, () => {
  it("reaches a day past the first and last times", () => {
    expect(
      blockedTimesWindow([
        { planDate: new Date(NINE), times: sunday.meetings },
        { planDate: new Date("2027-01-10T17:00:00Z"), times: [] },
      ])
    ).toStrictEqual({
      from: "2027-01-02T17:00:00.000Z",
      to: "2027-01-11T17:00:00.000Z",
    });
  });
});
