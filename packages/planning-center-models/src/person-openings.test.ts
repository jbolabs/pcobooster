import type {
  PlanningCenterAccessSnapshot,
  ServicesPermissionLevel,
} from "@pcobooster/planning-center-models/access";
import {
  canTakeOver,
  openingsFor,
  standingOn,
  teamsToSchedule,
} from "@pcobooster/planning-center-models/person-openings";
import type {
  FilledPositionPerson,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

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

describe(canTakeOver, () => {
  it("is for whoever plays it and isn't on the plan yet", () => {
    const keys = position("keys", { filledPeople: [dakota] });
    const groups = band(keys, position("bass", { neededCount: 1 }));
    const canTakeKeys = (personId: string, positionIds: string[]) =>
      canTakeOver(groups, keys, personId, new Set(positionIds));

    expect({
      simonPlaysKeys: canTakeKeys("simon", ["keys"]),
      simonPlaysBass: canTakeKeys("simon", ["bass"]),
      dakotaHasIt: canTakeKeys("dakota", ["keys"]),
    }).toStrictEqual({
      simonPlaysKeys: true,
      simonPlaysBass: false,
      dakotaHasIt: false,
    });
  });
});

/** Dakota is on the band and vocals on Sundays, and the band leader is the one signed in. */
const teamsFor = (sundayLevel: ServicesPermissionLevel) => {
  const snapshot: PlanningCenterAccessSnapshot = {
    people: { status: "granted" },
    services: {
      status: "granted",
      organizationAdministrator: false,
      planLevel: "Viewer",
      maxPlanLevel: sundayLevel,
      songLevel: "Viewer",
      canViewAllPeople: true,
      ledTeamCount: 1,
      serviceTypes: [{ id: "sunday", name: "Sunday", level: sundayLevel }],
    },
  };
  const teams = [
    { id: "band", serviceTypeId: "sunday", personIds: ["dakota"] },
    { id: "vocals", serviceTypeId: "sunday", personIds: ["dakota"] },
    { id: "hosts", serviceTypeId: "sunday", personIds: ["simon"] },
    { id: "youth", serviceTypeId: "wednesday", personIds: ["dakota"] },
    { id: "loose", serviceTypeId: null, personIds: ["dakota"] },
  ];
  return teamsToSchedule(teams, "dakota", snapshot, new Set(["band"])).map(
    ({ id }) => id
  );
};

describe("whose teams can be scheduled from their page", () => {
  it("is every team of theirs for an editor of that service type", () => {
    expect(teamsFor("Editor")).toStrictEqual(["band", "vocals"]);
  });

  it("is only the teams a scheduler leads", () => {
    expect(teamsFor("Scheduler")).toStrictEqual(["band"]);
  });
});

const standing = (...positions: TeamPosition[]) =>
  standingOn(band(...positions), "dakota", plays);

describe("where someone stands on a plan", () => {
  it("says what they are on, or said no to, before what is open", () => {
    const open = position("keys", { neededCount: 1 });
    expect(
      standing(open, position("drums", { filledPeople: [dakota] }))
    ).toMatchObject({ kind: "on", position: { name: "drums" } });
    expect(
      standing(
        open,
        position("bass", {
          declinedPeople: [
            {
              planPersonId: "pp-1",
              personId: "dakota",
              name: "Dakota Bennett",
              photoThumbnailUrl: null,
              reason: null,
            },
          ],
        })
      )
    ).toMatchObject({ kind: "declined", position: { name: "bass" } });
  });

  it("offers their open positions, or all of theirs when none is open", () => {
    const bass = position("bass", { neededCount: 0 });
    const drums = position("drums", { neededCount: 1 });
    expect(
      standing(position("keys", { neededCount: 1 }), bass, drums)
    ).toMatchObject({ kind: "off", open: true, positions: [{ name: "keys" }] });
    expect(standing(bass, drums)).toMatchObject({
      kind: "off",
      open: false,
      positions: [{ name: "bass" }],
    });
  });
});
