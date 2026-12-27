import { describe, expect, it } from "vitest";

import {
  planTimeClocks,
  planTimeDays,
} from "@/components/schedule/plan-time-display";

const range = (
  startDate: string,
  startTime: string,
  endDate = startDate,
  endTime = ""
) => ({ startDate, startTime, endDate, endTime });

describe("a plan’s times in a narrow list", () => {
  it("puts the start over the end", () => {
    expect(
      planTimeClocks(range("2026-12-27", "09:00", "2026-12-27", "10:15"))
    ).toStrictEqual({ start: "9:00 AM", end: "10:15 AM" });
  });

  it("says which day an overnight time ends", () => {
    expect(
      planTimeClocks(range("2026-12-31", "22:00", "2027-01-01", "00:30"))
    ).toStrictEqual({ start: "10:00 PM", end: "Fri 12:30 AM" });
  });

  it("groups times under their day once, also when one has just moved", () => {
    const entries = [
      { id: "a", edit: range("2026-12-27", "09:00") },
      { id: "b", edit: range("2026-12-24", "19:00") },
      { id: "c", edit: range("2026-12-27", "18:00") },
      { id: "d", edit: range("", "") },
    ];
    expect(
      planTimeDays(entries).map(({ day, entries: onDay }) => [
        day,
        onDay.map(({ id }) => id).join(","),
      ])
    ).toStrictEqual([
      ["Sun, Dec 27", "a,c"],
      ["Thu, Dec 24", "b"],
      [null, "d"],
    ]);
  });
});
