import { readUsualStaffing } from "@pcobooster/client/usual-staffing";
import type {
  Plan,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const plan = (id: string, sortDate: string): Plan => ({
  id,
  title: "",
  sortDate: new Date(sortDate),
  createdAt: new Date("2026-06-01T00:00:00.000Z"),
});

const roster = (ushers: number, asked: number): TeamPositionGroup[] => [
  {
    teamId: "welcome",
    teamName: "Welcome",
    positions: [
      {
        id: "usher",
        name: "Usher",
        teamId: "welcome",
        filledConfirmedCount: ushers,
        neededCount: asked - ushers,
      },
    ],
  },
];

describe(readUsualStaffing, () => {
  it("goes by the last four plans before today in the church's own days", async () => {
    const rosters = new Map([
      ["too-old", roster(6, 6)],
      ["sep-6", roster(1, 5)],
      ["sep-13", roster(2, 5)],
      ["sep-20", roster(1, 5)],
      ["sep-27", roster(1, 5)],
      ["tonight", roster(5, 5)],
    ]);
    const usual = await readUsualStaffing(
      {
        // Still September 30 in Los Angeles.
        now: new Date("2026-10-01T04:00:00.000Z"),
        orgTimeZone: "America/Los_Angeles",
      },
      {
        windows: async (windows) =>
          await Promise.resolve(
            windows.map((_window, index) =>
              index === 0
                ? [
                    plan("sep-6", "2026-09-06T16:00:00.000Z"),
                    plan("sep-13", "2026-09-13T16:00:00.000Z"),
                    plan("sep-20", "2026-09-20T16:00:00.000Z"),
                    plan("sep-27", "2026-09-27T16:00:00.000Z"),
                    plan("tonight", "2026-10-01T02:00:00.000Z"),
                  ]
                : [plan("too-old", "2026-08-16T16:00:00.000Z")]
            )
          ),
        rosters: async (plans) =>
          await Promise.resolve(plans.map(({ id }) => rosters.get(id) ?? [])),
      }
    );

    expect(usual).toStrictEqual([
      { key: "welcome:usher", filled: 2, asked: 5 },
    ]);
  });
});
