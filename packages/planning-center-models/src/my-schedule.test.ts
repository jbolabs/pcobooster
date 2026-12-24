import {
  blockoutEffects,
  formatDaySpan,
  monthDays,
  shiftMonth,
  spanBetween,
  spanCoversDay,
  spanDayCount,
} from "@pcobooster/planning-center-models/my-schedule";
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
