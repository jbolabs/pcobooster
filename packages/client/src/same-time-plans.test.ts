import { readSameTimePlans } from "@pcobooster/client/same-time-plans";
import { Forbidden } from "@pcobooster/contracts/faults/forbidden";
import type { Plan, PlanTime } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const service = (id: string, startsAt: string): PlanTime => ({
  id,
  name: "Service",
  timeType: "service",
  startsAt: new Date(startsAt),
  endsAt: null,
  teamReminders: [],
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});

const plan = (id: string, sortDate: string): Plan => ({
  id,
  title: "",
  sortDate: new Date(sortDate),
  createdAt: new Date("2026-09-01T00:00:00.000Z"),
});

/** 9 AM on Sunday, October 4 in Los Angeles. */
const NINE = "2026-10-04T16:00:00.000Z";

describe(readSameTimePlans, () => {
  it("reads rosters only of plans that start together, past a service type it can't open", async () => {
    const rostersRead: string[] = [];
    const plansByType = new Map([
      ["main", [plan("here", NINE), plan("later", "2026-10-11T16:00:00.000Z")]],
      // 6 PM that Sunday is already Monday in UTC.
      ["kids", [plan("nine", NINE), plan("six", "2026-10-05T01:00:00.000Z")]],
    ]);
    const found = await readSameTimePlans(
      {
        planId: "here",
        planDate: new Date(NINE),
        times: [service("t1", NINE)],
        orgTimeZone: "America/Los_Angeles",
      },
      {
        serviceTypes: async () =>
          await Promise.resolve([
            { id: "main", name: "Sunday", sequence: 0 },
            { id: "private", name: "Private", sequence: 1 },
            { id: "kids", name: "Kids", sequence: 2 },
          ]),
        plans: async (id) => {
          if (id === "private") {
            throw new Forbidden({ message: "No access" });
          }
          return await Promise.resolve(plansByType.get(id) ?? []);
        },
        times: async (_type, id) =>
          await Promise.resolve([
            service(
              `${id}-t`,
              id === "nine" ? NINE : "2026-10-05T01:00:00.000Z"
            ),
          ]),
        groups: async (_type, { id }) => {
          rostersRead.push(id);
          return await Promise.resolve([]);
        },
      }
    );

    expect(
      found.map(({ serviceTypeName, times }) => [serviceTypeName, times[0]?.id])
    ).toStrictEqual([["Kids", "nine-t"]]);
    expect(rostersRead).toStrictEqual(["nine"]);
  });
});
