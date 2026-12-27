import type {
  FilledPositionPerson,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import { restoreRosterPerson } from "./assign-person";
import {
  adjustOpenSlots,
  canAddSlot,
  canRemoveSlot,
  editRosterPerson,
  filled,
  isTemporary,
  listFormat,
  openSlots,
  personStatus,
} from "./roster";

const person: FilledPositionPerson = {
  id: "p",
  planPersonId: "pp",
  personId: "p",
  name: "Jordan",
  status: "pending",
  rawStatus: "U",
  notification: null,
};
const position: TeamPosition = {
  id: "keys",
  teamId: "band",
  name: "Keys",
  source: "team_position",
  neededCount: 1,
  filledPendingCount: 1,
  filledConfirmedCount: 0,
  filledPeople: [person],
};
const groups: TeamPositionGroup[] = [
  { teamId: "band", teamName: "Band", positions: [position] },
];

const identity = {
  planId: "plan",
  teamId: "band",
  positionId: "keys",
  personId: "p",
};

/** What the roster's one position holds. */
const countsOf = ([group]: readonly TeamPositionGroup[]) => {
  const [counted] = group.positions;
  return {
    pending: counted.filledPendingCount,
    declined: counted.declinedPeople?.length ?? 0,
    open: counted.neededCount,
  };
};

describe("lineup rules", () => {
  it("uses raw status for confirmed, declined, and removed; otherwise falls back", () => {
    for (const rawStatus of [" C ", "confirmed"]) {
      expect(personStatus({ ...person, rawStatus })).toBe("confirmed");
    }
    for (const rawStatus of ["D", "Declined", "Removed by scheduler"]) {
      expect(personStatus({ ...person, rawStatus })).toBe("declined");
    }
    expect(personStatus(person)).toBe("pending");
    expect(
      personStatus({ ...person, rawStatus: "unknown", status: "confirmed" })
    ).toBe("confirmed");
  });

  it("allows adding only for an open slot or a known record, and removing only when open", () => {
    expect(canAddSlot(position)).toBeTruthy();
    expect(canRemoveSlot(position)).toBeTruthy();
    expect(canAddSlot({ ...position, neededCount: 0 })).toBeFalsy();
    expect(
      canAddSlot({ ...position, neededCount: 0, neededPositionId: "record" })
    ).toBeTruthy();
    expect(canRemoveSlot({ ...position, neededCount: -1 })).toBeFalsy();
  });

  it("shows clamped counts and temporary positions", () => {
    expect(openSlots({ ...position, neededCount: -1 })).toBe(0);
    expect(filled(position)).toBe(1);
    expect(isTemporary(position)).toBeFalsy();
    expect(isTemporary({ ...position, source: "plan_member" })).toBeTruthy();
    expect(isTemporary({ ...position, source: undefined })).toBeFalsy();
  });

  it("updates filled counts, and reopens a spot only when someone is removed", () => {
    const [confirmed] = editRosterPerson(groups, identity, "confirmed")[0]
      .positions;
    expect(confirmed.filledConfirmedCount).toBe(1);
    expect(confirmed.filledPendingCount).toBe(0);
    expect(confirmed.filledPeople?.[0].rawStatus).toBe("C");
    expect(
      editRosterPerson(groups, identity, "pending")[0].positions[0]
        .filledPendingCount
    ).toBe(1);
    for (const [action, open] of [
      ["declined", 1],
      ["remove", 2],
    ] as const) {
      const [removed] = editRosterPerson(groups, identity, action)[0].positions;
      expect(removed.neededCount).toBe(open);
      expect(removed.filledPeople).toStrictEqual([]);
      expect(removed.filledPendingCount).toBe(0);
    }
  });

  it("keeps someone who declines on the position until their answer changes", () => {
    const declined = editRosterPerson(groups, identity, "declined");
    expect(
      declined[0].positions[0].declinedPeople?.map(({ name }) => name)
    ).toStrictEqual([person.name]);
    expect(countsOf(declined)).toStrictEqual({
      pending: 0,
      declined: 1,
      open: 1,
    });
    expect(
      countsOf(restoreRosterPerson(declined, { position, person }))
    ).toStrictEqual({ pending: 1, declined: 0, open: 1 });
    expect(
      countsOf(editRosterPerson(declined, identity, "remove"))
    ).toStrictEqual({ pending: 0, declined: 0, open: 1 });
  });

  it("leaves missing people and the source roster unchanged", () => {
    expect(
      editRosterPerson(groups, { ...identity, personId: "missing" }, "remove")
    ).toStrictEqual(groups);
    expect(position.filledPeople).toStrictEqual([person]);
  });

  it("adjusts only the matching position and never makes the open count negative", () => {
    expect(
      adjustOpenSlots(groups, "band", "keys", "add")[0].positions[0].neededCount
    ).toBe(2);
    const zero = adjustOpenSlots(groups, "band", "keys", "remove");
    expect(
      adjustOpenSlots(zero, "band", "keys", "remove")[0].positions[0]
        .neededCount
    ).toBe(0);
    expect(adjustOpenSlots(groups, "other", "keys", "add")).toStrictEqual(
      groups
    );
    expect(adjustOpenSlots(groups, "band", "other", "add")).toStrictEqual(
      groups
    );
  });

  it("formats names in lineup order", () => {
    expect(listFormat(["Eden", "Drew", "Cameron"])).toBe(
      "Eden, Drew, and Cameron"
    );
  });

  it("formats zero, one, and two names on Hermes without Intl.ListFormat", () => {
    expect(listFormat([])).toBe("");
    expect(listFormat(["Eden"])).toBe("Eden");
    expect(listFormat(["Eden", "Drew"])).toBe("Eden and Drew");
  });

  it("orders confirmed people first and then by name after a status edit", () => {
    const roster = [
      {
        ...groups[0],
        positions: [
          {
            ...position,
            filledPeople: [
              { ...person, name: "Zoe" },
              {
                ...person,
                planPersonId: "other",
                personId: "amy",
                name: "Amy",
              },
              {
                ...person,
                planPersonId: "third",
                personId: "ben",
                name: "Ben",
                status: "confirmed" as const,
                rawStatus: "C",
              },
            ],
          },
        ],
      },
    ];
    const [result] = editRosterPerson(roster, identity, "confirmed")[0]
      .positions;
    expect(result.filledPeople?.map((row) => row.name)).toStrictEqual([
      "Ben",
      "Zoe",
      "Amy",
    ]);
    expect(result.filledConfirmedCount).toBe(2);
    expect(result.filledPendingCount).toBe(1);
  });
});
