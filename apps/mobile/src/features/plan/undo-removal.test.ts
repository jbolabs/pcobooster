import { setTimeout as delay } from "node:timers/promises";

import { makeProductClient } from "@pcobooster/client/product-client";
import { RequestRejected } from "@pcobooster/contracts/faults/request-rejected";
import type {
  PlanItem,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { makeControlledFixture } from "../../harness/testing/controlled-fixture";
import { rosterAssignment } from "./assignment";
import { planReads } from "./reads";
import { songReads } from "./runsheet/reads";
import { PlanWriter } from "./writes";

const ids = { serviceTypeId: "1101", planId: "881261004" };

const names = (groups: TeamPositionGroup[] | undefined) =>
  groups?.[0]?.positions[0]?.filledPeople?.map(({ name }) => name);

/** A plan with one person on its first position, and the haptics its writes play. */
const setup = async (refuses?: string) => {
  const { fetch, transport } = makeControlledFixture();
  const { handle } = transport;
  transport.handle = async (tag, input, options) => {
    if (tag === refuses) {
      throw new RequestRejected({
        message: "Planning Center said no.",
        reason: "invalid-payload",
      });
    }
    return await handle(tag, input, options);
  };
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
    client,
    cache,
    haptics,
    position,
    name: person.name,
    assignment: rosterAssignment(ids, position, person),
    /** On this screen. */
    shown: () => names(cache.getQueryData<TeamPositionGroup[]>(reads.queryKey)),
    open: () =>
      cache.getQueryData<TeamPositionGroup[]>(reads.queryKey)?.[0].positions[0]
        .neededCount,
    /** In Planning Center. */
    saved: async () =>
      names(
        await client.run((api) =>
          api.catalog.teamPositions({ params: ids, query: {} })
        )
      ),
  };
};

/** The same plan with its times loaded, by id. */
const setupTimes = async () => {
  const { writer, client, cache, haptics } = await setup();
  const context = { client, scope: "test" };
  const times = planReads.times(context, ids);
  await cache.query(times);
  return {
    writer,
    haptics,
    shownTimes: () =>
      cache.getQueryData<PlanTime[]>(times.queryKey)?.map(({ id }) => id),
    savedTimes: async () => {
      const saved = await client.run((api) =>
        api.planTimes.list({ params: ids })
      );
      return saved.map(({ id }) => id);
    },
    roster: () =>
      cache.getQueryData<TeamPositionGroup[]>(
        planReads.groups(context, ids).queryKey
      ),
  };
};

/** The same plan with its songs loaded, and Morning Light's other key, A. */
const setupKeys = async (refuses?: string) => {
  const plan = await setup(refuses);
  const { client, cache } = plan;
  const context = { client, scope: "test" };
  const read = planReads.items(context, ids);
  const items = await cache.query(read);
  const item = items.find(({ song }) => song?.id === "5501");
  const options = await cache.query(songReads.options(context, "1101", "5501"));
  const arrangement = options?.arrangements[0];
  const key = arrangement?.keys.find(({ startingKey }) => startingKey === "A");
  if (item === undefined || arrangement === undefined || key === undefined) {
    throw new Error("The fixture needs the song in another key");
  }
  const keyIn = (list: readonly PlanItem[] | undefined) =>
    list?.find(({ id }) => id === item.id)?.key?.startingKey;
  return {
    ...plan,
    change: { item, change: { arrangement, key, from: "G", to: "A" } },
    keys: {
      shown: () => keyIn(cache.getQueryData<PlanItem[]>(read.queryKey)),
      saved: async () =>
        keyIn(await client.run((api) => api.planItems.list({ params: ids }))),
    },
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

describe("deleting a time with Undo", () => {
  it("takes the time off at once and deletes it only once Undo ends", async () => {
    const { writer, haptics, shownTimes, savedTimes } = await setupTimes();

    const held = writer.deleteTimeWithUndo("8812610041");
    await settle();
    expect(shownTimes()).not.toContain("8812610041");
    await expect(savedTimes()).resolves.toContain("8812610041");

    held.send();
    await settle();
    expect(shownTimes()).not.toContain("8812610041");
    await expect(savedTimes()).resolves.not.toContain("8812610041");
    expect(haptics).toStrictEqual([]);
  });

  it("puts the time and everyone on it back when it is undone", async () => {
    const { writer, roster, shownTimes, savedTimes } = await setupTimes();
    const before = roster();

    const held = writer.deleteTimeWithUndo("8812610041");
    await settle();
    expect(roster()).not.toStrictEqual(before);
    held.undo();
    await settle();

    expect(shownTimes()).toContain("8812610041");
    expect(roster()).toStrictEqual(before);
    await expect(savedTimes()).resolves.toContain("8812610041");
  });
});

describe("scheduling with Undo", () => {
  const hayden = {
    id: "4100102",
    fullName: "Hayden Collins",
    photoThumbnailUrl: null,
  };

  it("puts the person on the plan at once and tells Planning Center only once Undo ends", async () => {
    const { writer, position, name, shown, saved, haptics } = await setup();

    const held = writer.assignWithUndo(hayden, position, "Band");
    await settle();
    expect(shown()).toStrictEqual([name, "Hayden Collins"]);
    await expect(saved()).resolves.toStrictEqual([name]);

    held.send();
    await settle();
    expect(shown()).toStrictEqual([name, "Hayden Collins"]);
    await expect(saved()).resolves.toStrictEqual([name, "Hayden Collins"]);
    expect(haptics).toStrictEqual([]);
  });

  it("takes them off again when it is undone, and they can be scheduled after", async () => {
    const { writer, position, name, shown, saved } = await setup();

    writer.assignWithUndo(hayden, position, "Band").undo();
    await settle();
    expect(shown()).toStrictEqual([name]);
    await expect(saved()).resolves.toStrictEqual([name]);

    writer.assignWithUndo(hayden, position, "Band").send();
    await settle();
    await expect(saved()).resolves.toStrictEqual([name, "Hayden Collins"]);
  });
});

describe("replacing someone with Undo", () => {
  const hayden = {
    id: "4100102",
    fullName: "Hayden Collins",
    photoThumbnailUrl: null,
  };

  it("shows the new person at once, with as many spots open", async () => {
    const { writer, assignment, position, name, shown, open, saved } =
      await setup();
    const openBefore = open();

    writer.replaceWithUndo(assignment, hayden, position, "Band");
    await settle();

    expect(shown()).toStrictEqual(["Hayden Collins"]);
    expect(open()).toBe(openBefore);
    await expect(saved()).resolves.toStrictEqual([name]);
  });

  it("swaps them in Planning Center once Undo ends", async () => {
    const { writer, assignment, position, shown, saved, haptics } =
      await setup();

    writer.replaceWithUndo(assignment, hayden, position, "Band").send();
    await settle();

    expect(shown()).toStrictEqual(["Hayden Collins"]);
    await expect(saved()).resolves.toStrictEqual(["Hayden Collins"]);
    expect(haptics).toStrictEqual([]);
  });

  it("puts the first person back when it is undone, for good", async () => {
    const { writer, assignment, position, name, shown, saved } = await setup();

    const held = writer.replaceWithUndo(assignment, hayden, position, "Band");
    held.undo();
    held.send();
    await settle();

    expect(shown()).toStrictEqual([name]);
    await expect(saved()).resolves.toStrictEqual([name]);
  });
});

describe("adding a leader with their keys", () => {
  const leader = {
    id: "4100102",
    fullName: "Hayden Collins",
    photoThumbnailUrl: null,
  };

  it("changes nothing in Planning Center until Undo ends, then adds them and their key", async () => {
    const { writer, position, name, shown, saved, keys, change } =
      await setupKeys();

    const held = writer.assignLeaderWithUndo(leader, position, "Band", [
      change,
    ]);
    await settle();
    expect([shown(), keys.shown()]).toStrictEqual([
      [name, "Hayden Collins"],
      "A",
    ]);
    expect([await saved(), await keys.saved()]).toStrictEqual([[name], "G"]);

    held.send();
    await settle();
    expect([await saved(), await keys.saved()]).toStrictEqual([
      [name, "Hayden Collins"],
      "A",
    ]);
    expect(keys.shown()).toBe("A");
  });

  it("puts both back with one Undo", async () => {
    const { writer, position, name, shown, saved, keys, change } =
      await setupKeys();

    writer.assignLeaderWithUndo(leader, position, "Band", [change]).undo();
    await settle();

    expect(shown()).toStrictEqual([name]);
    expect(keys.shown()).toBe("G");
    await expect(saved()).resolves.toStrictEqual([name]);
    await expect(keys.saved()).resolves.toBe("G");
  });

  it("leaves the keys alone when the person can't be added", async () => {
    const { writer, position, name, shown, keys, change, haptics } =
      await setupKeys("schedule.assign");

    writer.assignLeaderWithUndo(leader, position, "Band", [change]).send();
    await settle();

    expect(shown()).toStrictEqual([name]);
    expect(keys.shown()).toBe("G");
    await expect(keys.saved()).resolves.toBe("G");
    expect(haptics).toStrictEqual(["error"]);
  });
});
