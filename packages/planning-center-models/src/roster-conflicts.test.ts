import type { BlockedTime } from "@pcobooster/planning-center-models/blocked-times";
import {
  describeRosterConflict,
  findRosterConflicts,
  rosterConflictLabel,
  scheduledPersonIds,
  servingElsewhere,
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
  planDate: new Date(NINE),
  orgTimeZone: ZONE,
};

/** On one service only. */
const on = (service: string) => ({
  assignedTimeIds: [service],
  serviceTimeIds: [service],
});

const kidsAt = (startsAt: string, ...people: FilledPositionPerson[]) => ({
  serviceTypeName: "Kids",
  times: [time("kids", startsAt)],
  groups: roster(...people),
});

const nobodyBlocked = new Map<string, BlockedTime[]>();

const blocked = (startsAt: string, endsAt: string): BlockedTime => ({
  startsAt: new Date(startsAt),
  endsAt: new Date(endsAt),
  timeZone: ZONE,
});
const ALL_DAY = blocked("2027-01-03T08:00:00Z", "2027-01-04T07:59:59Z");
/** 8:00 to 10:30 in the morning. */
const EARLY_MORNING = blocked("2027-01-03T16:00:00Z", "2027-01-03T18:30:00Z");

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
        blockedByPersonId: new Map([
          ["ana", [ALL_DAY]],
          ["someone-else", [ALL_DAY]],
        ]),
        otherPlans: [],
      })
    ).toStrictEqual(
      new Map([["ana", { away: { hours: null }, sameTime: [] }]])
    );
  });

  it("weighs part of a day against the services each person is on", () => {
    expect(
      findRosterConflicts(
        {
          ...sunday,
          groups: roster(person("ana", on("early")), person("ben", on("late"))),
        },
        {
          blockedByPersonId: new Map([
            ["ana", [EARLY_MORNING]],
            ["ben", [EARLY_MORNING]],
          ]),
          otherPlans: [],
        }
      )
    ).toStrictEqual(
      new Map([
        ["ana", { away: { hours: "8:00 AM to 10:30 AM" }, sameTime: [] }],
      ])
    );
  });

  it("names who serves on another plan at the same time", () => {
    expect(
      findRosterConflicts(sunday, {
        blockedByPersonId: nobodyBlocked,
        otherPlans: [kidsAt(NINE, person("ben"), person("eve"))],
      })
    ).toStrictEqual(
      new Map([
        [
          "ben",
          {
            away: null,
            sameTime: [{ serviceTypeName: "Kids", startsAt: new Date(NINE) }],
          },
        ],
      ])
    );
  });

  it("leaves out people who are only on the other service here", () => {
    const conflicts = findRosterConflicts(
      {
        ...sunday,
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
        blockedByPersonId: nobodyBlocked,
        otherPlans: [kidsAt(NINE, person("ben"), person("ana"))],
      }
    );
    expect([...conflicts.keys()]).toStrictEqual(["ana"]);
  });

  it("ignores a request declined on the other plan", () => {
    const conflicts = findRosterConflicts(sunday, {
      blockedByPersonId: nobodyBlocked,
      otherPlans: [
        kidsAt(NINE, person("ben", { rawStatus: "D" }), person("ana")),
      ],
    });
    expect([...conflicts.keys()]).toStrictEqual(["ana"]);
  });
});

describe(describeRosterConflict, () => {
  const both = {
    away: { hours: null },
    sameTime: [{ serviceTypeName: "Kids", startsAt: new Date(NINE) }],
  };

  it("says where someone not on this plan already serves at the same time", () => {
    const kids = kidsAt(
      ELEVEN,
      person("eve"),
      person("sam", { rawStatus: "D" })
    );

    expect(servingElsewhere("eve", sunday.times, [kids])).toStrictEqual([
      { serviceTypeName: "Kids", startsAt: new Date(ELEVEN) },
    ]);
    expect(
      ["sam", "ana"].flatMap((id) => servingElsewhere(id, sunday.times, [kids]))
    ).toHaveLength(0);
  });

  it("gives every reason, with times in the organization's zone", () => {
    expect(describeRosterConflict(both, ZONE)).toStrictEqual([
      "Blocked out that day",
      "Also on Kids at 9:00 AM",
    ]);
  });

  it("gives the hours when only part of the day is blocked", () => {
    const partDay = { away: { hours: "8:00 AM to 10:30 AM" }, sameTime: [] };
    expect(rosterConflictLabel(partDay)).toBe("Away 8 AM to 10:30 AM");
    expect(describeRosterConflict(partDay, ZONE)).toStrictEqual([
      "Blocked out 8:00 AM to 10:30 AM",
    ]);
  });

  it("puts the blockout first where only one reason fits", () => {
    expect(rosterConflictLabel(both)).toBe("Blocked out that day");
    expect(rosterConflictLabel({ ...both, away: null })).toBe("Also on Kids");
  });
});
