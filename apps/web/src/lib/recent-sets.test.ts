import { describe, expect, it } from "vitest";

import { setWindows, splitSets } from "@/lib/recent-sets";

const undated = (id: string) => ({
  id,
  title: id,
  createdAt: new Date("2026-01-01T00:00:00Z"),
});

const plan = (id: string, sortDate: string) => ({
  ...undated(id),
  sortDate: new Date(sortDate),
});

describe("recent sets", () => {
  it("reads two weeks ahead and 30 days at a time behind", () => {
    expect(setWindows("2026-03-10", 2)).toStrictEqual([
      { startDay: "2026-03-10", days: "14" },
      { startDay: "2026-02-08", days: "30" },
      { startDay: "2026-01-09", days: "30" },
    ]);
  });

  it("lists the soonest set first ahead of today, and the latest first behind it", () => {
    const { upcoming, past } = splitSets(
      [
        plan("next week", "2026-03-15T17:00:00Z"),
        plan("two weeks ago", "2026-02-22T18:00:00Z"),
        plan("in two weeks", "2026-03-22T17:00:00Z"),
        plan("last week", "2026-03-01T18:00:00Z"),
        undated("undated"),
      ],
      "2026-03-08",
      "America/Los_Angeles"
    );
    expect(upcoming.map(({ id }) => id)).toStrictEqual([
      "next week",
      "in two weeks",
    ]);
    expect(past.map(({ id }) => id)).toStrictEqual([
      "last week",
      "two weeks ago",
    ]);
  });

  it("keeps tonight's service ahead when its UTC day is already tomorrow", () => {
    const { upcoming, past } = splitSets(
      [
        plan("tonight", "2026-03-08T02:30:00Z"),
        plan("last night", "2026-03-07T03:30:00Z"),
      ],
      "2026-03-07",
      "America/Los_Angeles"
    );
    expect(upcoming.map(({ id }) => id)).toStrictEqual(["tonight"]);
    expect(past.map(({ id }) => id)).toStrictEqual(["last night"]);
  });
});
