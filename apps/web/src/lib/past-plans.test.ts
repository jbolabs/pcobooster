import { describe, expect, it } from "vitest";

import { listPastPlans, matchesPlanSearch } from "./past-plans";

const ZONE = "America/Los_Angeles";
const sunday = { id: "sunday", name: "Sunday Services", sequence: 0 };
const youth = { id: "youth", name: "Youth Night", sequence: 1 };
const plan = (id: string, sortDate: string, title = "") => ({
  id,
  title,
  sortDate,
});

const idsOf = (rows: readonly { planId: string }[]) =>
  rows.map(({ planId }) => planId);

describe(listPastPlans, () => {
  it("lists plans before the day, latest first, across service types", () => {
    const { rows, since } = listPastPlans(
      [
        {
          serviceType: sunday,
          plans: [
            plan("next", "2026-12-27T18:00:00Z"),
            plan("last", "2026-12-20T18:00:00Z"),
            plan("before", "2026-12-13T18:00:00Z"),
          ],
          hasMore: false,
        },
        {
          serviceType: youth,
          plans: [plan("youth", "2026-12-19T02:00:00Z")],
          hasMore: false,
        },
      ],
      "2026-12-24",
      ZONE
    );

    expect(idsOf(rows)).toStrictEqual(["last", "youth", "before"]);
    expect(since).toBeNull();
  });

  it("judges the day in the church's time zone", () => {
    const { rows } = listPastPlans(
      [
        {
          serviceType: sunday,
          plans: [
            plan("tonight", "2026-12-25T07:00:00Z"),
            plan("last-night", "2026-12-24T07:00:00Z"),
          ],
          hasMore: false,
        },
      ],
      "2026-12-24",
      ZONE
    );

    expect(idsOf(rows)).toStrictEqual(["last-night"]);
  });

  it("holds plans back until every service type has been read that far", () => {
    const { rows, since } = listPastPlans(
      [
        {
          serviceType: sunday,
          plans: [
            plan("dec", "2026-12-20T18:00:00Z"),
            plan("nov", "2026-11-15T18:00:00Z"),
          ],
          hasMore: true,
        },
        {
          serviceType: youth,
          plans: [
            plan("youth-dec", "2026-12-04T18:00:00Z"),
            plan("youth-2024", "2024-12-06T18:00:00Z"),
          ],
          hasMore: true,
        },
      ],
      "2026-12-24",
      ZONE
    );

    expect(idsOf(rows)).toStrictEqual(["dec", "youth-dec", "nov"]);
    expect(since).toBe("2026-11-15");
  });
});

describe(matchesPlanSearch, () => {
  const [row] = listPastPlans(
    [
      {
        serviceType: sunday,
        plans: [plan("easter", "2026-04-05T17:00:00Z", "Easter")],
        hasMore: false,
      },
    ],
    "2026-12-24",
    ZONE
  ).rows;

  it.each([
    ["easter", true],
    ["sunday serv", true],
    ["apr 5", true],
    ["christmas", false],
  ])("searching %s matches: %s", (search, expected) => {
    expect(row !== undefined && matchesPlanSearch(row, search, ZONE)).toBe(
      expected
    );
  });
});
