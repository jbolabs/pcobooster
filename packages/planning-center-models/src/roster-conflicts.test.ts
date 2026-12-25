import {
  describeRosterConflict,
  findRosterConflicts,
  rosterConflictLabel,
  scheduledPersonIds,
  serviceDays,
  sharesServiceStart,
} from "@pcobooster/planning-center-models/roster-conflicts";
import type {
  FilledPositionPerson,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const ZONE = "America/Los_Angeles";
/** 9:00 and 11:00 on Sunday, January 3 in Los Angeles. */
const NINE = "2027-01-03T17:00:00Z";
const ELEVEN = "2027-01-03T19:00:00Z";

const time = (
  id: string,
  startsAt: string,
  timeType: PlanTime["timeType"] = "service"
): PlanTime => ({
  id,
  name: id,
  startsAt: new Date(startsAt),
  endsAt: null,
  timeType,
  teamReminders: null,
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});

const person = (
  personId: string,
  overrides: Partial<FilledPositionPerson> = {}
): FilledPositionPerson => ({
  id: personId,
  planPersonId: `plan-person-${personId}`,
  personId,
  name: personId,
  status: "confirmed",
  rawStatus: "C",
  notification: null,
  ...overrides,
});

const roster = (...people: FilledPositionPerson[]): TeamPositionGroup[] =>
  people.map((filled, index) => ({
    teamId: "band",
    teamName: "Band",
    positions: [
      {
        id: `position-${index}`,
        name: "Keys",
        teamId: "band",
        source: "team_position",
        filledPeople: [filled],
      },
    ],
  }));

const sunday = {
  times: [
    time("rehearsal", "2027-01-03T15:30:00Z", "rehearsal"),
    time("early", NINE),
    time("late", ELEVEN),
  ],
  groups: roster(person("ben"), person("ana")),
};

const kidsAt = (startsAt: string, ...people: FilledPositionPerson[]) => ({
  serviceTypeName: "Kids",
  times: [time("kids", startsAt)],
  groups: roster(...people),
});

const nobodyBlocked = new Set<string>();

describe(scheduledPersonIds, () => {
  it("lists each person once, without those who declined", () => {
    expect(
      scheduledPersonIds(
        roster(
          person("cal"),
          person("ana"),
          person("cal"),
          person("dee", { rawStatus: "D" }),
          person("guest", { personId: null })
        )
      )
    ).toStrictEqual(["ana", "cal"]);
  });
});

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
        [time("rehearsal", "2027-01-01T03:00:00Z", "rehearsal")],
        new Date(NINE),
        ZONE
      ),
    ]).toStrictEqual(["2027-01-03"]);
  });
});

describe(sharesServiceStart, () => {
  it("compares services, not rehearsals", () => {
    expect(
      sharesServiceStart(sunday.times, [time("kids", ELEVEN)])
    ).toBeTruthy();
    expect(
      sharesServiceStart(sunday.times, [
        time("kids", "2027-01-03T15:30:00Z", "rehearsal"),
      ])
    ).toBeFalsy();
  });
});

describe(findRosterConflicts, () => {
  it("names who blocked the day out", () => {
    expect(
      findRosterConflicts(sunday, {
        blockedPersonIds: new Set(["ana", "someone-else"]),
        otherPlans: [],
      })
    ).toStrictEqual(new Map([["ana", { blockedOut: true, sameTime: [] }]]));
  });

  it("names who serves on another plan at the same time", () => {
    expect(
      findRosterConflicts(sunday, {
        blockedPersonIds: nobodyBlocked,
        otherPlans: [kidsAt(NINE, person("ben"), person("eve"))],
      })
    ).toStrictEqual(
      new Map([
        [
          "ben",
          {
            blockedOut: false,
            sameTime: [{ serviceTypeName: "Kids", startsAt: new Date(NINE) }],
          },
        ],
      ])
    );
  });

  it("leaves out people who are only on the other service here", () => {
    const conflicts = findRosterConflicts(
      {
        times: sunday.times,
        groups: roster(
          person("ben", {
            assignedTimeIds: ["rehearsal", "late"],
            serviceTimeIds: ["late"],
          }),
          person("ana", {
            assignedTimeIds: ["early"],
            serviceTimeIds: ["early"],
          })
        ),
      },
      {
        blockedPersonIds: nobodyBlocked,
        otherPlans: [kidsAt(NINE, person("ben"), person("ana"))],
      }
    );
    expect([...conflicts.keys()]).toStrictEqual(["ana"]);
  });

  it("ignores a request declined on the other plan", () => {
    const conflicts = findRosterConflicts(sunday, {
      blockedPersonIds: nobodyBlocked,
      otherPlans: [
        kidsAt(NINE, person("ben", { rawStatus: "D" }), person("ana")),
      ],
    });
    expect([...conflicts.keys()]).toStrictEqual(["ana"]);
  });
});

describe(describeRosterConflict, () => {
  const both = {
    blockedOut: true,
    sameTime: [{ serviceTypeName: "Kids", startsAt: new Date(NINE) }],
  };

  it("gives every reason, with times in the organization's zone", () => {
    expect(describeRosterConflict(both, ZONE)).toStrictEqual([
      "Blocked out that day",
      "Also on Kids at 9:00 AM",
    ]);
  });

  it("puts the blockout first where only one reason fits", () => {
    expect(rosterConflictLabel(both)).toBe("Blocked out that day");
    expect(rosterConflictLabel({ ...both, blockedOut: false })).toBe(
      "Also on Kids"
    );
  });
});
