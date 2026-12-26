import { weekConflicts } from "@pcobooster/client/team-away";
import type {
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const ZONE = "America/Los_Angeles";

const service = (id: string, startsAt: string, endsAt: string): PlanTime => ({
  id,
  name: id,
  startsAt: new Date(startsAt),
  endsAt: new Date(endsAt),
  timeType: "service",
  teamReminders: null,
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});

const band = (assignedTimeIds: string[]): TeamPositionGroup[] => [
  {
    teamId: "band",
    teamName: "Band",
    positions: [
      {
        id: "keys",
        name: "Keys",
        teamId: "band",
        source: "team_position",
        filledPeople: [
          {
            id: "ana",
            planPersonId: "plan-person-ana",
            personId: "ana",
            name: "Ana",
            status: "confirmed",
            rawStatus: "C",
            notification: null,
            assignedTimeIds,
          },
        ],
      },
    ],
  },
];

const weekOf = (planId: string, dateKey: string, times: string[]) => ({
  plan: { id: planId },
  dateKey,
  groups: band(times),
});

/** Ana is away 5 PM to 9 PM on Sunday, January 3. */
const away = {
  members: [],
  byPlanId: new Map(),
  blockedByPersonId: new Map([
    [
      "ana",
      [
        {
          startsAt: new Date("2027-01-04T01:00:00Z"),
          endsAt: new Date("2027-01-04T05:00:00Z"),
          timeZone: ZONE,
        },
      ],
    ],
  ]),
  timesByPlanId: new Map([
    [
      "first",
      [
        service("morning", "2027-01-03T17:00:00Z", "2027-01-03T18:00:00Z"),
        service("evening", "2027-01-04T02:00:00Z", "2027-01-04T03:00:00Z"),
      ],
    ],
    [
      "second",
      [service("next", "2027-01-11T02:00:00Z", "2027-01-11T03:00:00Z")],
    ],
  ]),
};

describe(weekConflicts, () => {
  it("marks someone only in the week and at the service they are away for", () => {
    const first = "2027-01-03T17:00:00.000Z";
    const marked = (week: ReturnType<typeof weekOf>) =>
      [...weekConflicts(away, week, ZONE)].map(([personId, conflict]) => [
        personId,
        conflict.away?.hours,
      ]);

    expect({
      evening: marked(weekOf("first", first, ["evening"])),
      morning: marked(weekOf("first", first, ["morning"])),
      nextWeek: marked(weekOf("second", "2027-01-11T02:00:00.000Z", ["next"])),
    }).toStrictEqual({
      evening: [["ana", "5:00 PM to 9:00 PM"]],
      morning: [],
      nextWeek: [],
    });
  });
});
