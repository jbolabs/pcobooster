import {
  dayToBlock,
  blockoutEffects,
  formatDaySpan,
  isFullyBlocked,
  mergeAwayEvents,
  joinPositions,
  listBlockouts,
  monthDays,
  pickDay,
  rehearsalLines,
  requestNote,
  requestsWithoutNote,
  shiftMonth,
  spanBetween,
  spanCoversDay,
  spanDayCount,
  statusByDay,
  statusByPlan,
} from "@pcobooster/planning-center-models/my-schedule";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const week = { startDay: "2026-12-28", endDay: "2027-01-03" };

describe("day spans", () => {
  it("orders days dragged backwards", () => {
    expect(spanBetween("2027-01-03", "2026-12-28")).toStrictEqual(week);
  });

  it("includes both ends and counts them", () => {
    expect(spanCoversDay(week, "2026-12-28")).toBeTruthy();
    expect(spanCoversDay(week, "2027-01-03")).toBeTruthy();
    expect(spanCoversDay(week, "2027-01-04")).toBeFalsy();
    expect(spanDayCount(week)).toBe(7);
  });

  it("labels one day once and a range with both ends", () => {
    expect(
      formatDaySpan({ startDay: "2027-01-03", endDay: "2027-01-03" })
    ).toBe("Sun, Jan 3");
    expect(formatDaySpan(week)).toBe("Mon, Dec 28 to Sun, Jan 3");
  });
});

describe("months", () => {
  it("moves across a year end", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });

  it("starts weeks on Sunday and knows leap years", () => {
    const february = monthDays("2028-02");
    // February 1, 2028 is a Tuesday.
    expect(february.slice(0, 3)).toStrictEqual([null, null, "2028-02-01"]);
    expect(february.at(-1)).toBe("2028-02-29");
  });
});

const idsOf = ({ declined, kept }: ReturnType<typeof blockoutEffects>) => ({
  declined: declined.map(({ id }) => id),
  kept: kept.map(({ id }) => id),
});

describe(blockoutEffects, () => {
  it("declines unanswered requests and keeps accepted ones, by organization day", () => {
    const items = [
      // Saturday 7 PM Pacific, already Sunday in UTC.
      {
        id: "saturday",
        status: "pending" as const,
        sortDate: new Date("2027-01-10T03:00:00Z"),
      },
      {
        id: "sunday",
        status: "confirmed" as const,
        sortDate: new Date("2027-01-10T17:00:00Z"),
      },
      {
        id: "next-week",
        status: "pending" as const,
        sortDate: new Date("2027-01-17T17:00:00Z"),
      },
    ];
    const sunday = { startDay: "2027-01-10", endDay: "2027-01-10" };
    const weekend = { startDay: "2027-01-09", endDay: "2027-01-10" };

    expect(
      idsOf(blockoutEffects(sunday, items, "America/Los_Angeles"))
    ).toStrictEqual({ declined: [], kept: ["sunday"] });
    expect(
      idsOf(blockoutEffects(weekend, items, "America/Los_Angeles"))
    ).toStrictEqual({ declined: ["saturday"], kept: ["sunday"] });
  });
});

const PACIFIC = "America/Los_Angeles";
const entry = (
  id: string,
  status: "confirmed" | "pending",
  sortDate: string,
  serviceTypeName = "Sunday"
) => ({
  id,
  status,
  sortDate: new Date(sortDate),
  planId: `plan-${id}`,
  serviceTypeName,
});

describe(requestNote, () => {
  const request = entry("ask", "pending", "2027-01-10T17:00:00Z");

  it("names another service that day, and a blocked day first", () => {
    // 6 PM Pacific on the 10th is already the 11th in UTC.
    const evening = entry("eve", "confirmed", "2027-01-11T02:00:00Z", "Youth");
    expect(requestNote(request, [request, evening], [], PACIFIC)).toBe(
      "Also serving at Youth that day"
    );
    expect(
      requestNote(
        request,
        [request, evening],
        [{ startDay: "2027-01-09", endDay: "2027-01-10" }],
        PACIFIC
      )
    ).toBe("You blocked this day");
  });

  it("says nothing about services on other days", () => {
    const monday = entry("mon", "confirmed", "2027-01-11T17:00:00Z", "Youth");
    expect(requestNote(request, [request, monday], [], PACIFIC)).toBeNull();
    expect(statusByDay([request, monday], PACIFIC).get("2027-01-11")).toBe(
      "confirmed"
    );
  });
});

describe(requestsWithoutNote, () => {
  it("leaves out blocked days and two requests on one day", () => {
    const clear = entry("clear", "pending", "2027-01-17T17:00:00Z");
    const blocked = entry("blocked", "pending", "2027-01-03T17:00:00Z");
    const morning = entry("am", "pending", "2027-01-10T17:00:00Z", "Sunday");
    // 6 PM Pacific on the 10th is already the 11th in UTC.
    const evening = entry("pm", "pending", "2027-01-11T02:00:00Z", "Youth");
    const all = [clear, blocked, morning, evening];
    expect(
      requestsWithoutNote(
        all.map((service) => ({ service, positions: [service] })),
        all,
        [week],
        PACIFIC
      ).map(({ service }) => service.id)
    ).toStrictEqual(["clear"]);
    expect(requestNote(morning, all, [week], PACIFIC)).toBe(
      "Also asked for Youth that day"
    );
  });
});

describe(dayToBlock, () => {
  it("is the service’s day at the church, unless that is blocked", () => {
    // 6 PM Pacific on the 10th is already the 11th in UTC.
    const evening = entry("eve", "pending", "2027-01-11T02:00:00Z");
    expect([
      dayToBlock(evening, [week], PACIFIC),
      dayToBlock(
        evening,
        [{ startDay: "2027-01-09", endDay: "2027-01-10" }],
        PACIFIC
      ),
    ]).toStrictEqual(["2027-01-10", null]);
  });
});

describe(statusByDay, () => {
  it("shows an unanswered request over a service on the same day", () => {
    const days = statusByDay(
      [
        entry("a", "pending", "2027-01-10T17:00:00Z"),
        entry("b", "confirmed", "2027-01-11T02:00:00Z"),
        entry("c", "confirmed", "2027-01-17T17:00:00Z"),
      ],
      PACIFIC
    );
    expect([...days]).toStrictEqual([
      ["2027-01-10", "pending"],
      ["2027-01-17", "confirmed"],
    ]);
  });
});

const positionIds = (joined: ReturnType<typeof joinPositions>) =>
  joined.map(({ positions }) => positions.map(({ id }) => id));

describe(joinPositions, () => {
  const morning = new Date("2027-01-03T17:00:00Z");
  const evening = new Date("2027-01-04T02:00:00Z");
  const keys = {
    id: "keys",
    planId: "sunday",
    status: "pending" as const,
    sortDate: morning,
    serviceTimes: [morning],
  };

  it("joins two positions at one service, in the order they came", () => {
    const youth = { ...keys, id: "youth", planId: "youth" };
    expect(
      positionIds(joinPositions([keys, youth, { ...keys, id: "vocals" }]))
    ).toStrictEqual([["keys", "vocals"], ["youth"]]);
  });

  it("keeps positions apart at other times, or once one is answered", () => {
    expect(
      positionIds(
        joinPositions([
          keys,
          { ...keys, id: "evening", serviceTimes: [evening] },
          { ...keys, id: "accepted", status: "confirmed" },
        ])
      )
    ).toStrictEqual([["keys"], ["evening"], ["accepted"]]);
  });

  it("keeps positions apart on a plan the person answers separately", () => {
    expect(
      positionIds(
        joinPositions([keys, { ...keys, id: "vocals" }], new Set(["sunday"]))
      )
    ).toStrictEqual([["keys"], ["vocals"]]);
  });
});

describe(listBlockouts, () => {
  const weekly = {
    id: "weekly",
    startDay: "2026-01-06",
    endDay: "2026-01-06",
    repeats: true,
  };
  const trip = {
    id: "trip",
    startDay: "2027-01-02",
    endDay: "2027-01-04",
    repeats: false,
  };

  it("lists a repeating blockout under its next dates, in date order", () => {
    const listed = listBlockouts(
      [weekly, trip],
      new Map([
        [
          "weekly",
          [
            { startDay: "2027-01-12", endDay: "2027-01-12" },
            { startDay: "2027-01-05", endDay: "2027-01-05" },
          ],
        ],
      ])
    );
    expect(listed).toStrictEqual([
      {
        id: "trip",
        startDay: "2027-01-02",
        endDay: "2027-01-04",
        repeats: false,
      },
      {
        id: "weekly",
        startDay: "2027-01-05",
        endDay: "2027-01-05",
        repeats: true,
      },
    ]);
  });

  it("leaves a repeating blockout out until its next dates are read", () => {
    const listed = listBlockouts([weekly, trip], new Map());
    expect(listed.map(({ id }) => id)).toStrictEqual(["trip"]);
  });
});

describe(pickDay, () => {
  it("starts, ends, and restarts a stretch, in either order", () => {
    const first = pickDay(null, "2027-01-12");
    const range = pickDay(first, "2027-01-09");
    expect(range).toStrictEqual({
      startDay: "2027-01-09",
      endDay: "2027-01-12",
    });
    expect(pickDay(range, "2027-01-10")).toStrictEqual({
      startDay: "2027-01-10",
      endDay: "2027-01-10",
    });
  });

  it("clears the only picked day when it is tapped again", () => {
    const first = pickDay(null, "2027-01-12");
    expect(first).toStrictEqual({
      startDay: "2027-01-12",
      endDay: "2027-01-12",
    });
    expect(pickDay(first, "2027-01-12")).toBeNull();
  });
});

const awayEvent = (title: string, startDay: string, endDay: string) => ({
  id: `${startDay}:${title}`,
  title,
  startDay,
  endDay,
});

describe("choosing what to block", () => {
  it("knows a span is blocked when several blockouts cover it together", () => {
    const blocked = [
      { startDay: "2026-10-09", endDay: "2026-10-10" },
      { startDay: "2026-10-11", endDay: "2026-10-12" },
    ];
    expect(
      isFullyBlocked({ startDay: "2026-10-10", endDay: "2026-10-12" }, blocked)
    ).toBeTruthy();
    expect(
      isFullyBlocked({ startDay: "2026-10-12", endDay: "2026-10-13" }, blocked)
    ).toBeFalsy();
  });

  it("blocks shared days once and keeps back-to-back events apart", () => {
    expect(
      mergeAwayEvents([
        awayEvent("Flight", "2026-10-12", "2026-10-12"),
        awayEvent("Trip", "2026-10-10", "2026-10-12"),
        awayEvent("Camp", "2026-10-13", "2026-10-14"),
      ])
    ).toStrictEqual([
      {
        startDay: "2026-10-10",
        endDay: "2026-10-12",
        titles: ["Trip", "Flight"],
      },
      { startDay: "2026-10-13", endDay: "2026-10-14", titles: ["Camp"] },
    ]);
  });
});

describe(statusByPlan, () => {
  it("leaves a plan to answer while any position there is unanswered", () => {
    expect([
      ...statusByPlan([
        { planId: "sunday", status: "pending" },
        { planId: "sunday", status: "confirmed" },
        { planId: "midweek", status: "confirmed" },
      ]),
    ]).toStrictEqual([
      ["sunday", "pending"],
      ["midweek", "confirmed"],
    ]);
  });
});

const time = (
  id: string,
  name: string,
  timeType: PlanTime["timeType"],
  startsAt: string
): PlanTime => ({
  id,
  name,
  timeType,
  startsAt: new Date(startsAt),
  endsAt: null,
  teamReminders: [],
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});

describe(rehearsalLines, () => {
  const times = [
    time("service", "", "service", "2026-10-11T16:00:00Z"),
    time("soundcheck", "", "rehearsal", "2026-10-11T14:30:00Z"),
    // Thursday evening in Los Angeles, already Friday in UTC.
    time("band", "Band rehearsal", "rehearsal", "2026-10-09T02:00:00Z"),
    time("choir", "Choir rehearsal", "rehearsal", "2026-10-08T02:00:00Z"),
  ];

  it("lists only the person's own, by the organization's day", () => {
    expect(
      rehearsalLines(
        { sortDate: new Date("2026-10-11T16:00:00Z") },
        ["soundcheck", "band"],
        times,
        "America/Los_Angeles"
      )
    ).toStrictEqual([
      { id: "band", text: "Band rehearsal, Thu, Oct 8, 7:00 PM" },
      { id: "soundcheck", text: "Rehearsal, 7:30 AM" },
    ]);
  });
});
