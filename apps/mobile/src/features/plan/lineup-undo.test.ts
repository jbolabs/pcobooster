import type {
  FilledPositionPerson,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import { untouchedAssignment } from "./lineup-undo";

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
