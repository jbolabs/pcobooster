import { describe, expect, it } from "vitest";

import { assembleDashboard, sortRows } from "./dashboard";
import {
  cachedDashboard,
  commitmentGroups,
  commitmentPlan,
  describeCommitment,
  describeMonth,
  parseMonthParam,
  placeholderDetail,
} from "./person-detail";
import {
  computeTeamHealth,
  describeHealth,
  describePersonTiredness,
  describeTeamLoad,
  isListSignal,
  personSignals,
  signalLabel,
} from "./team-health";
import type { DashboardMonth, MonthDay, Roster, ServingRhythm } from "./types";

const october: DashboardMonth = {
  year: 2026,
  monthIndex: 9,
  label: "October 2026",
  daysInMonth: 31,
  startsOnWeekday: 4,
};

const rhythm = (overrides: Partial<ServingRhythm> = {}): ServingRhythm => ({
  lastServedOn: null,
  nextServingOn: null,
  servedDays30: 0,
  servedDays90: 0,
  servedDays180: 0,
  upcomingDays30: 0,
  typicalGapDays: null,
  requests180: 0,
  declined180: 0,
  pendingUpcoming: 0,
  nextPendingOn: null,
  declinedAhead: [],
  ...overrides,
});

describe("The person's month", () => {
  const later: MonthDay = {
    day: 18,
    kind: "service",
    positionName: "Keys",
    serviceTypeName: "Sunday",
    status: "U",
    planUrl: "/services/1101/plans/9/lineup",
  };
  const sunday: MonthDay = {
    day: 4,
    kind: "service",
    positionName: "Keys",
    serviceTypeName: "Sunday",
    status: "C",
    planUrl: "/services/1101/plans/8/lineup",
  };
  const rehearsal: MonthDay = {
    day: 3,
    kind: "rehearsal",
    positionName: "Keys",
    planUrl: "/services/1101/plans/8/lineup",
  };
  const entries = [later, sunday, rehearsal];

  it("splits commitments around the org day and orders them by day", () => {
    const groups = commitmentGroups(entries, october, "2026-10-04");
    expect(
      groups.map((group) => [
        group.title,
        group.entries.map((entry) => entry.day),
      ])
    ).toStrictEqual([
      ["Coming up", [4, 18]],
      ["Earlier this month", [3]],
    ]);
    expect(commitmentGroups(entries, october, "2026-11-02")).toStrictEqual([
      { title: null, isPast: true, entries: [rehearsal, sunday, later] },
    ]);
  });

  it("describes commitments and counts distinct days", () => {
    expect(describeCommitment(later)).toBe("Keys · Sunday · Pending");
    expect(describeCommitment(rehearsal)).toBe("Keys · Rehearsal");
    expect(describeMonth(entries)).toBe("2 services · 1 rehearsal");
    expect(describeMonth([])).toBe("Nothing scheduled");
  });

  it("opens the plan a commitment belongs to", () => {
    expect(commitmentPlan(later)).toStrictEqual({
      serviceTypeId: "1101",
      planId: "9",
    });
    expect(commitmentPlan({ planUrl: "/elsewhere" })).toBeNull();
  });

  it("accepts only YYYY-MM month params", () => {
    expect(parseMonthParam("2026-11")).toBe("2026-11");
    expect(parseMonthParam("2026-11-01")).toBeNull();
    expect(parseMonthParam(["2026-11"])).toBeNull();
  });

  it("paints a known person from the dashboard for its month only", () => {
    const roster: Roster = {
      generatedAt: "",
      month: october,
      people: [
        {
          id: "p",
          name: "Pat Lee",
          initials: "PL",
          photoThumbnailUrl: null,
          teams: ["Band"],
        },
      ],
      teams: [],
      ledTeamIds: [],
      ledTeams: [],
    };
    const dashboard = cachedDashboard(roster, [
      {
        id: "p",
        rhythm: rhythm(),
        roles: ["Keys"],
        servedPositions: [],
        tirednessDays: [],
        monthDays: entries,
      },
    ]);
    expect(placeholderDetail(dashboard, "p", null)).toMatchObject({
      person: { name: "Pat Lee" },
      previousMonth: "2026-09",
      nextMonth: "2026-11",
      continuation: null,
    });
    expect(placeholderDetail(dashboard, "p", "2026-11")).toBeUndefined();
    expect(placeholderDetail(dashboard, "someone-else", null)).toBeUndefined();
    expect(
      placeholderDetail(cachedDashboard(undefined, []), "p", null)
    ).toBeUndefined();
  });
});

describe("Signals on the organization's day", () => {
  it("flags a reply waiting within a week and who is due or not serving", () => {
    const waiting = personSignals(
      rhythm({
        pendingUpcoming: 2,
        nextPendingOn: "2026-10-08",
        nextServingOn: "2026-10-08",
      }),
      "2026-10-04",
      null
    );
    expect(waiting).toStrictEqual([
      { kind: "waiting", nextPendingOn: "2026-10-08", pending: 2 },
    ]);
    const notServing = personSignals(rhythm(), "2026-10-04", null);
    expect(notServing).toStrictEqual([
      { kind: "due", daysSinceServed: null, typicalGapDays: null },
    ]);
    expect(notServing.every(isListSignal)).toBeTruthy();
    const due = personSignals(
      rhythm({ lastServedOn: "2026-08-01" }),
      "2026-10-04",
      null
    );
    expect(due.filter(isListSignal)).toStrictEqual([]);
  });

  it("finds drifting regulars and heavy loads against the team pace", () => {
    expect(
      personSignals(
        rhythm({
          lastServedOn: "2026-07-01",
          servedDays180: 6,
          typicalGapDays: 14,
        }),
        "2026-10-04",
        null
      ).map((signal) => signal.kind)
    ).toStrictEqual(["drifting", "due"]);
    expect(
      personSignals(
        rhythm({ servedDays30: 4, nextServingOn: "2026-10-11" }),
        "2026-10-04",
        3
      )
    ).toStrictEqual([
      { kind: "overloaded", basis: "recent", days: 4, teamPace: 3 },
    ]);
  });

  it("names each signal in a word or two", () => {
    expect(
      [
        { kind: "waiting", nextPendingOn: "2026-10-08", pending: 2 } as const,
        { kind: "due", daysSinceServed: null, typicalGapDays: null } as const,
        { kind: "due", daysSinceServed: 64, typicalGapDays: null } as const,
      ].map(signalLabel)
    ).toStrictEqual(["Pending", "Not serving", "Due"]);
  });

  it("compares a heavy load with the team, and leaves out counts already shown", () => {
    expect(
      describeTeamLoad([
        { kind: "overloaded", basis: "team-pace", days: 9, teamPace: 4 },
      ])
    ).toBe("Served 9 days in 90 (team median 4)");
    expect(
      describeTeamLoad([
        { kind: "overloaded", basis: "recent", days: 4, teamPace: 3 },
      ])
    ).toBeNull();
  });

  it("summarizes team health over loaded members", () => {
    const { members } = assembleDashboard(
      {
        generatedAt: "",
        month: october,
        people: ["a", "b", "c"].map((id) => ({
          id,
          name: id,
          initials: id,
          photoThumbnailUrl: null,
          teams: [],
        })),
        teams: [],
        ledTeamIds: [],
        ledTeams: [],
      },
      [
        {
          id: "a",
          rhythm: rhythm({ servedDays90: 9, nextServingOn: "2026-10-11" }),
          roles: [],
          servedPositions: [],
          tirednessDays: [],
          monthDays: [],
        },
        {
          id: "b",
          rhythm: rhythm({ servedDays90: 1, nextServingOn: "2026-10-11" }),
          roles: [],
          servedPositions: [],
          tirednessDays: [],
          monthDays: [],
        },
        {
          id: "c",
          rhythm: rhythm({ servedDays90: 1, nextServingOn: "2026-10-11" }),
          roles: [],
          servedPositions: [],
          tirednessDays: [],
          monthDays: [],
        },
      ],
      {
        scopePersonIds: ["a", "b", "c"],
        sampleCount: 3,
        loadingPersonIds: new Set(),
      }
    );
    const health = computeTeamHealth(members, [], "2026-10-04");
    expect(health.status).toBe("stretched");
    expect(describeHealth(health)).toBe(
      "3 of 3 people served in the last 90 days, but the busiest 1 person covered 82% of serving days."
    );
  });

  it("says when half a team is tired, ahead of who carries it", () => {
    const { members } = assembleDashboard(
      {
        generatedAt: "",
        month: october,
        teams: [],
        ledTeamIds: [],
        ledTeams: [],
        people: ["a", "b", "c"].map((id) => ({
          id,
          name: id,
          initials: id,
          photoThumbnailUrl: null,
          teams: [],
        })),
      },
      ["a", "b", "c"].map((id) => ({
        id,
        rhythm: rhythm({ servedDays90: id === "a" ? 11 : 1 }),
        roles: [],
        servedPositions: [],
        // Weekly for a month behind and ahead is 100; one service last week is 24.
        tirednessDays:
          id === "c"
            ? [{ offset: -4, kind: "service" as const }]
            : [-25, -18, -11, -4, 3, 10, 17, 24].map((offset) => ({
                offset,
                kind: "service" as const,
              })),
        monthDays: [],
      })),
      {
        scopePersonIds: ["a", "b", "c"],
        sampleCount: 3,
        loadingPersonIds: new Set(),
      }
    );
    expect(describeHealth(computeTeamHealth(members, [], "2026-10-04"))).toBe(
      "3 of 3 people served in the last 90 days, and 2 are tired right now. Consider giving some of them a week off."
    );
    expect(
      members.map((member) => describePersonTiredness(member.tirednessDays))
    ).toStrictEqual(["100, Tired", "100, Tired", "24, Rested"]);
    expect(
      sortRows(
        members.map((member) => ({ person: member, member, loading: false })),
        "tiredness"
      ).at(-1)?.person.id
    ).toBe("c");
  });
});
