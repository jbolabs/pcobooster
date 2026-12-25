import type {
  Blockout,
  FilledPositionPerson,
  PlanTime,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import { isAwayFor, openingsFor, plansTheyMayServe } from "./person-openings";

const position = (
  id: string,
  details: Partial<TeamPosition> = {}
): TeamPosition => ({ id, name: id, teamId: "band", ...details });

const band = (...positions: TeamPosition[]): TeamPositionGroup[] => [
  { teamId: "band", teamName: "Band", positions },
];

const dakota: FilledPositionPerson = {
  id: "dakota",
  personId: "dakota",
  planPersonId: "pp-1",
  name: "Dakota Bennett",
  status: "confirmed",
  rawStatus: "C",
  notification: null,
};

const plays = new Set(["keys", "bass"]);

const names = (groups: TeamPositionGroup[]) =>
  openingsFor(groups, "dakota", plays).map(({ name }) => name);

describe("positions someone could take on a plan", () => {
  it("lists only open positions they are on the roster for", () => {
    expect(
      names(
        band(
          position("keys", { neededCount: 1 }),
          position("bass", { neededCount: 0 }),
          position("drums", { neededCount: 1 })
        )
      )
    ).toStrictEqual(["keys"]);
  });

  it("counts a decline nobody has covered as open", () => {
    expect(
      names(
        band(
          position("bass", {
            neededCount: 0,
            declinedPeople: [
              {
                planPersonId: "pp-2",
                personId: "simon",
                name: "Simon Adeyemi",
                photoThumbnailUrl: null,
                reason: null,
              },
            ],
          })
        )
      )
    ).toStrictEqual(["bass"]);
  });

  it("offers nothing on a plan they already serve on, and offers it to others", () => {
    const groups = band(
      position("keys", { neededCount: 1 }),
      position("bass", { filledPeople: [dakota] })
    );
    expect({
      dakota: names(groups),
      simon: openingsFor(groups, "simon", plays).map(({ name }) => name),
    }).toStrictEqual({ dakota: [], simon: ["keys"] });
  });
});

const ZONE = "America/Los_Angeles";

/** 2027 instants written as Pacific wall time. */
const pacific = (time: string) => new Date(`2027-${time}:00-08:00`);

const away = (startsAt: string, endsAt: string): Blockout => ({
  id: startsAt,
  startsAt: pacific(startsAt),
  endsAt: pacific(endsAt),
  timeZone: ZONE,
  reason: "",
  description: "",
  share: true,
});

const meets = (
  timeType: PlanTime["timeType"],
  startsAt: string,
  endsAt: string
): PlanTime => ({
  id: startsAt,
  name: "",
  timeType,
  startsAt: pacific(startsAt),
  endsAt: pacific(endsAt),
  teamReminders: [],
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});

describe(plansTheyMayServe, () => {
  it("drops whole days off, and asks for times only near other blockouts", () => {
    const plans = ["01-02", "01-10", "01-17", "02-07", "02-21"].map((day) => ({
      day,
      sortDate: pacific(`${day}T10:00`),
    }));
    const blockouts = [
      away("01-10T00:00", "01-10T23:59"),
      away("01-17T18:00", "01-17T21:00"),
      // Weeks away that start and end far from any plan.
      away("02-14T12:00", "03-20T12:00"),
    ];
    expect(
      plansTheyMayServe(
        plans,
        { blockouts, declinedDays: [] },
        pacific("01-01T08:00"),
        ZONE
      ).map(({ plan, needsTimes }) => [plan.day, needsTimes])
    ).toStrictEqual([
      ["01-02", false],
      ["01-17", true],
      ["02-07", false],
      ["02-21", true],
    ]);
  });
});

describe(isAwayFor, () => {
  const sunday = pacific("01-17T10:00");
  const morning = meets("service", "01-17T10:00", "01-17T11:30");

  it("leaves a morning service open to someone away that evening", () => {
    const evening = [away("01-17T18:00", "01-17T21:00")];
    expect([
      isAwayFor(sunday, [morning], evening, ZONE),
      isAwayFor(
        sunday,
        [morning, meets("service", "01-17T19:00", "01-17T20:00")],
        evening,
        ZONE
      ),
    ]).toStrictEqual([false, true]);
  });

  it("counts a later service day, but not a rehearsal on another day", () => {
    const monday = [away("01-18T00:00", "01-18T23:59")];
    expect([
      isAwayFor(
        sunday,
        [morning, meets("service", "01-18T19:00", "01-18T20:00")],
        monday,
        ZONE
      ),
      isAwayFor(
        sunday,
        [morning, meets("rehearsal", "01-18T19:00", "01-18T20:00")],
        monday,
        ZONE
      ),
    ]).toStrictEqual([true, false]);
  });
});
