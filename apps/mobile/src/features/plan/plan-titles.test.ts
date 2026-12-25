import { makeProductClient } from "@pcobooster/client/product-client";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { makeFixtureFetch } from "../../harness/fixture-transport";
import { planTitlesMutation } from "./plan-titles";
import { planReads } from "./reads";

/** "Hope in the Dark", in the series "Advent: Waiting". */
const HOPE = { serviceTypeId: "1101", planId: "881261129" };

const setup = async ({ failing = false } = {}) => {
  const fixtureFetch = makeFixtureFetch({ latencyMs: 0 });
  const context = {
    client: makeProductClient({
      url: "https://fixtures.invalid",
      client: "expo",
      credentials: "omit",
      fetch: async (input, init) => {
        const request = new Request(input, init);
        if (failing && request.method === "PATCH") {
          throw new TypeError("Network request failed");
        }
        return await fixtureFetch(request);
      },
    }),
    scope: "user:1:org:a",
  };
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const plan = planReads.plan(context, HOPE);
  const plans = planReads.plans(context, HOPE.serviceTypeId);
  await Promise.all([cache.query(plan), cache.query(plans)]);
  const mutation = new MutationObserver(
    cache,
    planTitlesMutation(context, cache, HOPE)
  );
  return {
    save: async (edit: { title?: string; seriesTitle?: string }) =>
      await mutation.mutate(edit),
    /** The titles in the plan's header, then in Services. */
    shown: () => {
      const listed = cache
        .getQueryData(plans.queryKey)
        ?.find(({ id }) => id === HOPE.planId);
      return [cache.getQueryData(plan.queryKey), listed].map(
        (row) => `${row?.title} / ${row?.seriesTitle}`
      );
    },
    reread: async () => {
      const row = await cache.query({ ...plan, staleTime: 0 });
      return `${row?.title} / ${row?.seriesTitle}`;
    },
  };
};

describe(planTitlesMutation, () => {
  it("shows a new title in the plan and in Services, and keeps it", async () => {
    const plan = await setup();
    await plan.save({ title: "Hope arrives" });
    expect(plan.shown()).toStrictEqual([
      "Hope arrives / Advent: Waiting",
      "Hope arrives / Advent: Waiting",
    ]);
    await expect(plan.reread()).resolves.toBe("Hope arrives / Advent: Waiting");
  });

  it("puts the saved title back when the change fails", async () => {
    const plan = await setup({ failing: true });
    await expect(plan.save({ title: "Hope arrives" })).rejects.toThrow(
      "Couldn’t reach pcobooster"
    );
    expect(plan.shown()).toStrictEqual([
      "Hope in the Dark / Advent: Waiting",
      "Hope in the Dark / Advent: Waiting",
    ]);
  });
});
