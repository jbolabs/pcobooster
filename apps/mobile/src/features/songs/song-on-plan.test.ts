import { setTimeout as delay } from "node:timers/promises";

import { makeProductClient } from "@pcobooster/client/product-client";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { makeFixtureFetch } from "../../harness/fixture-transport";
import { planReads } from "../plan/reads";
import { PlanWriter } from "../plan/writes";
import { songsReads } from "./reads";
import { firstPick, songOnPlan } from "./song-on-plan";

const ids = { serviceTypeId: "1101", planId: "881261011" };
const MORNING_LIGHT = "5501";
/** Its default arrangement, in Jordan's key. */
const IN_A = { arrangementId: "55011", keyId: "550112" };

/** "Morning Light in A, 300s": the last item. */
const lastOf = (items: readonly PlanItem[] | undefined) => {
  const item = items?.at(-1);
  return `${item?.title} in ${item?.key?.startingKey}, ${item?.length}s`;
};

const setup = async () => {
  const client = makeProductClient({
    url: "https://fixtures.invalid",
    client: "expo",
    credentials: "omit",
    fetch: makeFixtureFetch({ latencyMs: 0 }),
  });
  const cache = new QueryClient();
  const context = { client, scope: "test" };
  const items = planReads.items(context, ids);
  const [options, before] = await Promise.all([
    cache.query(songsReads.options(context, ids.serviceTypeId, MORNING_LIGHT)),
    cache.query(items),
  ]);
  const errors: string[] = [];
  const writer = new PlanWriter(
    client,
    cache,
    "test",
    ids,
    ({ message }) => {
      errors.push(message);
    },
    () => {
      errors.push("late haptic");
    }
  );
  const { input, item } = songOnPlan(options, IN_A);
  return {
    options,
    count: before.length,
    errors,
    held: writer.addItemWithUndo(input, item),
    shown: () => cache.getQueryData(items.queryKey),
    saved: async () =>
      await client.run((api) => api.planItems.list({ params: ids })),
  };
};

describe("the arrangement and key a song starts in", () => {
  it("is what its page was opened in, else the usual one", async () => {
    const { options } = await setup();
    expect([
      firstPick(options, IN_A),
      firstPick(options, { arrangementId: "gone", keyId: "550112" }),
    ]).toStrictEqual([
      { arrangementId: "55011", keyId: "550112" },
      { arrangementId: "55011", keyId: "550111" },
    ]);
  });
});

describe("adding a song to a plan with Undo", () => {
  it("shows it at the end in the chosen key, and saves it once Undo ends", async () => {
    const plan = await setup();
    await delay(20);
    expect(lastOf(plan.shown())).toBe("Morning Light in A, 300s");
    await expect(plan.saved()).resolves.toHaveLength(plan.count);

    plan.held.send();
    await delay(20);
    expect(lastOf(await plan.saved())).toBe("Morning Light in A, 300s");
    expect(plan.shown()).toHaveLength(plan.count + 1);
    expect(plan.errors).toStrictEqual([]);
  });

  it("leaves the plan as it was when undone", async () => {
    const plan = await setup();
    plan.held.undo();
    await delay(20);

    expect(plan.shown()).toHaveLength(plan.count);
    await expect(plan.saved()).resolves.toHaveLength(plan.count);
  });
});
