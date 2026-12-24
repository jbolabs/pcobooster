import {
  blockoutsByDay,
  describeBlockoutDates,
  describeBlockoutLength,
  isAwayNow,
  upcomingBlockouts,
} from "@pcobooster/planning-center-models/blockouts";
import type { Blockout } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const LOS_ANGELES = "America/Los_Angeles";
const october = { year: 2026, monthIndex: 9, daysInMonth: 31 };

const blockout = (overrides: Partial<Blockout>): Blockout => ({
  id: "b",
  reason: "Vacation",
  startsAt: new Date("2026-10-30T07:00:00.000Z"),
  endsAt: new Date("2026-11-03T07:59:00.000Z"),
  description: "",
  share: true,
  timeZone: LOS_ANGELES,
  ...overrides,
});

describe("Blockouts on their own calendar", () => {
  // 00:00 Oct 30 Pacific (07:00 UTC) to 23:59 Nov 2 Pacific, after DST ends (07:59 UTC Nov 3).
  const allDay = blockout({});

  it("reads an all-day range as entered, not shifted by UTC", () => {
    expect(describeBlockoutDates(allDay, "UTC", "2026-10-01")).toBe(
      "Fri, Oct 30 to Mon, Nov 2"
    );
    expect(describeBlockoutLength(allDay, "UTC")).toBe("4 days");
  });

  it("falls back to the organization zone when the blockout has none or an invalid one", () => {
    const evening = blockout({
      startsAt: new Date("2026-10-04T01:00:00.000Z"),
      endsAt: new Date("2026-10-04T03:00:00.000Z"),
      timeZone: "Not/AZone",
    });
    expect(describeBlockoutDates(evening, LOS_ANGELES, "2026-10-01")).toBe(
      "Sat, Oct 3, 6:00 PM to 8:00 PM"
    );
    expect(describeBlockoutLength(evening, LOS_ANGELES)).toBeNull();
  });

  it("shows the year only outside the current year", () => {
    const later = blockout({
      startsAt: new Date("2027-01-02T08:00:00.000Z"),
      endsAt: new Date("2027-01-03T07:59:00.000Z"),
    });
    expect(describeBlockoutDates(later, LOS_ANGELES, "2026-10-01")).toBe(
      "Sat, Jan 2, 2027"
    );
  });

  it("marks the month's blocked days on the blockout's calendar", () => {
    const evening = blockout({
      id: "evening",
      startsAt: new Date("2026-10-31T01:00:00.000Z"),
      endsAt: new Date("2026-10-31T03:00:00.000Z"),
    });
    const byDay = blockoutsByDay(october, [allDay, evening], "UTC");
    expect(
      [...byDay].map(([day, blockouts]) => [day, blockouts.map(({ id }) => id)])
    ).toStrictEqual([
      [30, ["b", "evening"]],
      [31, ["b"]],
    ]);
  });

  it("knows when someone is away right now", () => {
    expect(
      isAwayNow(allDay, new Date("2026-10-31T12:00:00.000Z"))
    ).toBeTruthy();
    expect(isAwayNow(allDay, new Date("2026-10-29T12:00:00.000Z"))).toBeFalsy();
  });
});

describe("The blockout list", () => {
  it("folds a repeating blockout into its next date, soonest first", () => {
    const weekly = (id: string, day: string) =>
      blockout({
        id,
        reason: "Class",
        startsAt: new Date(`${day}T07:00:00.000Z`),
        endsAt: new Date(`${day}T20:00:00.000Z`),
        repeatingBlockoutId: "class",
      });
    const rows = upcomingBlockouts([
      weekly("class-3", "2026-10-21"),
      blockout({ id: "trip", startsAt: new Date("2026-10-09T07:00:00.000Z") }),
      weekly("class-1", "2026-10-07"),
      weekly("class-2", "2026-10-14"),
    ]);
    expect(rows.map((row) => [row.blockout.id, row.laterDates])).toStrictEqual([
      ["class-1", 2],
      ["trip", 0],
    ]);
  });
});
