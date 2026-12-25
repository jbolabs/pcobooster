import { setTimeout as delay } from "node:timers/promises";

import { makeProductClient } from "@pcobooster/client/product-client";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { makeControlledFixture } from "../../harness/testing/controlled-fixture";
import { rosterAssignment } from "./assignment";
import { planReads } from "./reads";
import { PlanWriter } from "./writes";

const ids = { serviceTypeId: "1101", planId: "881261004" };

const names = (groups: TeamPositionGroup[] | undefined) =>
  groups?.[0]?.positions[0]?.filledPeople?.map(({ name }) => name);

/** A plan with one person on its first position, and the haptics its writes play. */
const setup = async () => {
  const { fetch } = makeControlledFixture();
  const client = makeProductClient({
    url: "https://fixtures.invalid",
    client: "expo",
    credentials: "omit",
    fetch,
  });
  const cache = new QueryClient();
  const reads = planReads.groups({ client, scope: "test" }, ids);
  const [group] = await cache.query(reads);
  const [position] = group.positions;
  const [person] = position.filledPeople ?? [];
  if (person === undefined) {
    throw new Error("The fixture needs a person");
  }
  const haptics: string[] = [];
  const writer = new PlanWriter(
    client,
    cache,
    "test",
    ids,
    () => {
      haptics.push("error");
    },
    () => {
      haptics.push("success");
    }
  );
  return {
    writer,
    haptics,
    position,
    name: person.name,
    assignment: rosterAssignment(ids, position, person),
    /** On this screen. */
    shown: () => names(cache.getQueryData<TeamPositionGroup[]>(reads.queryKey)),
    /** In Planning Center. */
    saved: async () =>
      names(
        await client.run((api) =>
          api.catalog.teamPositions({ params: ids, query: {} })
        )
      ),
  };
};

/** Lets every queued write that can run finish. */
const settle = async () => {
  await delay(20);
};

describe("unscheduling with Undo", () => {
  it("takes the person off the screen at once and tells Planning Center only later", async () => {
    const { writer, assignment, name, shown, saved, haptics } = await setup();

    const held = writer.removeWithUndo(assignment);
    await settle();
    expect(shown()).toStrictEqual([]);
    await expect(saved()).resolves.toStrictEqual([name]);

    held.send();
    await settle();
    expect(shown()).toStrictEqual([]);
    await expect(saved()).resolves.toStrictEqual([]);
    expect(haptics).toStrictEqual([]);
  });

  it("puts the person back when it is undone, for good", async () => {
    const { writer, assignment, name, shown, saved } = await setup();

    const held = writer.removeWithUndo(assignment);
    held.undo();
    held.send();
    await settle();

    expect(shown()).toStrictEqual([name]);
    await expect(saved()).resolves.toStrictEqual([name]);
  });

  it("goes out before the next change to the plan, and can't be undone after", async () => {
    const { writer, assignment, position, shown, saved } = await setup();

    const held = writer.removeWithUndo(assignment);
    await expect(writer.adjust(position, "add")).resolves.toBeTruthy();
    held.undo();
    await settle();

    expect(shown()).toStrictEqual([]);
    await expect(saved()).resolves.toStrictEqual([]);
  });

  it("ends the offer when the person was already gone", async () => {
    const { writer, assignment } = await setup();
    await writer.remove(assignment);

    await expect(
      writer.removeWithUndo(assignment).released
    ).resolves.toBeFalsy();
  });
});
