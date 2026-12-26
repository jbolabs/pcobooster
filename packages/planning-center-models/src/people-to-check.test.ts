import {
  askedLabel,
  assignmentsOfPeople,
  countPeople,
  unansweredAssignments,
  unansweredPeople,
} from "@pcobooster/planning-center-models/people-to-check";
import type {
  FilledPositionPerson,
  PlanPersonNotification,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const sent = (sentAt: string): PlanPersonNotification => ({
  prepared: false,
  sentAt,
  senderName: null,
});
const PREPARED: PlanPersonNotification = {
  prepared: true,
  sentAt: null,
  senderName: null,
};

const person = (
  name: string,
  status: "pending" | "confirmed",
  notification: PlanPersonNotification | null = null
): FilledPositionPerson => ({
  id: name,
  planPersonId: `on-${name}`,
  personId: name,
  name,
  status,
  rawStatus: status === "pending" ? "U" : "C",
  notification,
});

const groupsOf = (
  positions: Record<string, FilledPositionPerson[]>
): TeamPositionGroup[] => [
  {
    teamId: "band",
    teamName: "Band",
    positions: Object.entries(positions).map(([name, filledPeople]) => ({
      id: name,
      name,
      teamId: "band",
      filledPeople,
    })),
  },
];

const LATE_EVENING = "2026-12-15T06:30:00Z";

describe(unansweredAssignments, () => {
  it("lists only who hasn't answered, asked longest ago first and never asked last", () => {
    const groups = groupsOf({
      Keys: [person("Ana", "pending", PREPARED), person("Ben", "confirmed")],
      Bass: [person("Cy", "pending", sent("2026-12-18T18:00:00Z"))],
      Drums: [person("Dee", "pending", sent("2026-12-11T18:00:00Z"))],
    });

    expect(
      unansweredAssignments(groups).map(
        (row) => `${row.person.name} on ${row.position.name}`
      )
    ).toStrictEqual(["Dee on Drums", "Cy on Bass", "Ana on Keys"]);
  });

  it("lists both positions of one person, who counts once", () => {
    const rows = unansweredAssignments(
      groupsOf({
        Keys: [person("Ana", "pending")],
        Vocals: [person("Ana", "pending")],
      })
    );

    expect([rows.length, countPeople(rows)]).toStrictEqual([2, 1]);
  });
});

describe(assignmentsOfPeople, () => {
  it("finds every position of the people given", () => {
    const groups = groupsOf({
      Keys: [person("Ana", "confirmed"), person("Ben", "pending")],
      Vocals: [person("Ana", "pending")],
    });

    expect(
      assignmentsOfPeople(groups, new Map([["Ana", "away"]])).map(
        ({ position }) => position.name
      )
    ).toStrictEqual(["Keys", "Vocals"]);
  });
});

describe(askedLabel, () => {
  it.each([
    [sent(LATE_EVENING), "asked Dec 14"],
    [PREPARED, "not notified yet"],
    [null, null],
  ])("reads %j as %s in the church's zone", (notification, expected) => {
    const rows = unansweredAssignments(
      groupsOf({ Keys: [person("Ana", "pending", notification)] })
    );

    expect(
      rows.map((row) => askedLabel(row, "America/Los_Angeles"))
    ).toStrictEqual([expected]);
  });
});

describe(unansweredPeople, () => {
  it("lists each person once, longest wait first, apart from those not told yet", () => {
    const { asked, unsent } = unansweredPeople([
      {
        planId: "jan-3",
        groups: groupsOf({
          Keys: [person("Ana", "pending", PREPARED)],
          Bass: [person("Cy", "pending", sent("2026-12-18T18:00:00Z"))],
          Drums: [person("Dee", "confirmed")],
        }),
      },
      {
        planId: "jan-10",
        groups: groupsOf({
          Keys: [person("Dee", "pending", sent("2026-12-11T18:00:00Z"))],
          Vocals: [person("Cy", "pending", sent("2026-12-04T18:00:00Z"))],
          Tenor: [person("Dee", "pending", PREPARED)],
        }),
      },
    ]);
    const lines = (people: typeof asked) =>
      people.map(({ person: { name }, requests }) => [
        name,
        ...requests.map(
          ({ planId, position }) => `${position.name} on ${planId}`
        ),
      ]);

    expect(lines(asked)).toStrictEqual([
      ["Cy", "Bass on jan-3", "Vocals on jan-10"],
      ["Dee", "Keys on jan-10"],
    ]);
    expect(lines(unsent)).toStrictEqual([
      ["Ana", "Keys on jan-3"],
      ["Dee", "Tenor on jan-10"],
    ]);
  });
});
