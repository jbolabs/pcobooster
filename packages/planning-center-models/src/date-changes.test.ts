import { findDateChanges } from "@pcobooster/planning-center-models/date-changes";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const on = (id: string) => ({
  id,
  personId: id,
  planPersonId: `on-plan-${id}`,
  name: id,
  status: "confirmed" as const,
  rawStatus: "C",
  notification: null,
});

const plan = (
  planId: string,
  dateKey: string,
  positions: { name: string; people: string[]; neededCount?: number }[]
) => ({
  planId,
  dateKey,
  groups: [
    {
      teamId: "band",
      teamName: "Band",
      positions: positions.map(({ people, ...position }) => ({
        id: `${planId}-${position.name}`,
        teamId: "band",
        ...position,
        filledPeople: people.map(on),
      })),
    },
  ] satisfies TeamPositionGroup[],
});

/**
 * Jordan is on Keys on January 10 and can't make it. Casey is on Drums that day. Sam and Riley
 * are free, and Casey could also take Keys.
 */
const changesFor = (plans: ReturnType<typeof plan>[]) =>
  findDateChanges({
    planId: "jan-10",
    position: { teamId: "band", name: "Keys" },
    personId: "jordan",
    freeIds: new Set(["sam", "riley", "casey"]),
    plans: [
      plan("jan-10", "2027-01-10", [
        { name: "Keys", people: ["jordan"] },
        { name: "Drums", people: ["casey"] },
      ]),
      ...plans,
    ],
  }).map(({ planId, position, person }) => [
    planId,
    position.id,
    person?.name ?? "open",
  ]);

describe(findDateChanges, () => {
  it("finds free people on the same position, soonest first", () => {
    expect(
      changesFor([
        plan("jan-24", "2027-01-24", [{ name: "Keys", people: ["riley"] }]),
        plan("jan-17", "2027-01-17", [
          { name: "keys ", people: ["sam", "busy"] },
          { name: "Drums", people: ["casey"] },
        ]),
      ])
    ).toStrictEqual([
      ["jan-17", "jan-17-keys ", "sam"],
      ["jan-24", "jan-24-Keys", "riley"],
    ]);
  });

  it("offers an open spot after the people who could trade", () => {
    expect(
      changesFor([
        plan("jan-17", "2027-01-17", [
          { name: "Keys", people: ["sam"], neededCount: 2 },
        ]),
        plan("jan-24", "2027-01-24", [
          { name: "Keys", people: ["jordan"], neededCount: 1 },
        ]),
      ])
    ).toStrictEqual([
      ["jan-17", "jan-17-Keys", "sam"],
      ["jan-17", "jan-17-Keys", "open"],
    ]);
  });

  it("leaves out someone already on another position of this plan", () => {
    expect(
      changesFor([
        plan("jan-17", "2027-01-17", [
          { name: "Keys", people: ["casey", "sam"] },
        ]),
      ])
    ).toStrictEqual([["jan-17", "jan-17-Keys", "sam"]]);
  });

  it("leaves out plans the person giving their date away already serves on", () => {
    expect(
      changesFor([
        plan("jan-17", "2027-01-17", [
          { name: "Keys", people: ["sam"] },
          { name: "Vocals", people: ["jordan"] },
        ]),
        plan("jan-24", "2027-01-24", [{ name: "Keys", people: ["riley"] }]),
      ])
    ).toStrictEqual([["jan-24", "jan-24-Keys", "riley"]]);
  });
});
