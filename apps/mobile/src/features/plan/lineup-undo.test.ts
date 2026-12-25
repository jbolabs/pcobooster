import type {
  FilledPositionPerson,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import {
  shortNames,
  spotsNotReopened,
  untouchedAssignment,
} from "./lineup-undo";

const drums = {
  planId: "plan-1",
  teamId: "band",
  positionId: "drums",
  personId: "avery",
};

const avery: FilledPositionPerson = {
  id: "avery",
  personId: "avery",
  planPersonId: "pp-1",
  name: "Avery Woods",
  photoThumbnailUrl: null,
  status: "pending",
  rawStatus: "U",
  notification: { prepared: true, sentAt: null, senderName: null },
};

const planWith = (
  filledPeople: FilledPositionPerson[]
): TeamPositionGroup[] => [
  {
    teamId: "band",
    teamName: "Band",
    positions: [{ id: "drums", name: "Drums", teamId: "band", filledPeople }],
  },
];

const emailed = {
  prepared: false,
  sentAt: "2026-10-01T00:00:00Z",
  senderName: "Lee",
};

describe(untouchedAssignment, () => {
  it.each([
    { now: "as added", people: [avery], planPersonId: "pp-1" },
    { now: "taken off", people: [], planPersonId: undefined },
    {
      now: "confirmed",
      people: [{ ...avery, status: "confirmed" as const }],
      planPersonId: undefined,
    },
    {
      now: "emailed",
      people: [{ ...avery, notification: emailed }],
      planPersonId: undefined,
    },
  ])("finds $planPersonId when someone is $now", (example) => {
    expect(
      untouchedAssignment(planWith(example.people), drums)?.person.planPersonId
    ).toBe(example.planPersonId);
  });
});

const planWithDrumsOpen = (neededCount: number): TeamPositionGroup[] => [
  {
    teamId: "band",
    teamName: "Band",
    positions: [{ id: "drums", name: "Drums", teamId: "band", neededCount }],
  },
];

const added = {
  ids: { serviceTypeId: "type-1", planId: "plan-1" },
  identity: drums,
  before: planWithDrumsOpen(1),
  seat: {
    key: "plan-1:band:drums:0",
    planId: "plan-1",
    teamId: "band",
    teamName: "Band",
    positionId: "drums",
    positionName: "Drums",
    timePreferenceOptionId: null,
  },
};

describe(spotsNotReopened, () => {
  it.each([
    { open: 1, names: [] },
    { open: 0, names: ["Drums"] },
  ])("is $names when $open of 1 is open after", async ({ open, names }) => {
    await expect(
      spotsNotReopened(
        [added],
        [added],
        async () => await Promise.resolve(planWithDrumsOpen(open))
      )
    ).resolves.toStrictEqual(names);
  });

  it("leaves out a position someone else added is still on", async () => {
    const stayed = { ...added, identity: { ...drums, personId: "riley" } };

    await expect(
      spotsNotReopened(
        [added, stayed],
        [added],
        async () => await Promise.resolve(planWithDrumsOpen(0))
      )
    ).resolves.toStrictEqual([]);
  });
});

describe(shortNames, () => {
  it.each([
    [["Drums"], "Drums"],
    [["Drums", "Bass"], "Drums and Bass"],
    [["Drums", "Bass", "Keys"], "Drums, Bass, and 1 more"],
  ])("names %j", (names, expected) => {
    expect(shortNames(names)).toBe(expected);
  });
});
