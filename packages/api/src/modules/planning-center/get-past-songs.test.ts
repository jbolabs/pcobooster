import { getPastSongs } from "@pcobooster/api/modules/planning-center/get-past-songs";
import { createBasicPlanningCenterClient } from "@pcobooster/api/planning-center/core-client";
import { PlanningCenterPlanItemsService } from "@pcobooster/api/planning-center/services/plan-items-service";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import { testPlanningCenterToken } from "@pcobooster/api/testing/server";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const row = (type: string, title: string, sequence: number) => ({
  type: "Item",
  id: `${title}-${sequence}`,
  attributes: { item_type: type, title, sequence },
  relationships: {
    song: { data: type === "song" ? { type: "Song", id: title } : null },
  },
});

const TWO_SERVICES = [
  row("header", "Evening service", 3),
  row("song", "Dawn", 4),
  row("header", "Morning service", 1),
  row("song", "River", 2),
  row("header", "Backup", 5),
  row("song", "Hill", 6),
];

interface Order {
  readonly data: readonly Partial<ReturnType<typeof row>>[];
  readonly links?: { readonly next: string };
}

/** Answers each plan's order by its id; a plan without one is gone. */
const setup = (orders: Record<string, Order>) => {
  const asked: string[] = [];
  const planItems = new PlanningCenterPlanItemsService(
    createBasicPlanningCenterClient(
      testPlanningCenterToken,
      httpClientFor(async (input) => {
        const url = new URL(input instanceof Request ? input.url : input);
        const planId = /plans\/(?<id>\w+)\/items$/u.exec(url.pathname)?.groups
          ?.id;
        asked.push(planId ?? url.pathname);
        const order = orders[planId ?? ""];
        return await Promise.resolve(
          order === undefined
            ? Response.json(
                { errors: [{ title: "Not Found" }] },
                { status: 404 }
              )
            : Response.json(order)
        );
      })
    )
  );
  return {
    asked,
    songsOn: async (...planIds: string[]) => {
      const { plans } = await Effect.runPromise(
        getPastSongs(
          planIds.map((planId) => ({ serviceTypeId: "sunday", planId })),
          { planItems }
        )
      );
      return plans;
    },
  };
};

describe(getPastSongs, () => {
  it("says which service each song was in, without the ones in reserve", async () => {
    const { songsOn } = setup({ may: { data: TWO_SERVICES } });
    await expect(songsOn("may")).resolves.toStrictEqual([
      {
        planId: "may",
        songs: [
          { songId: "River", half: "am" },
          { songId: "Dawn", half: "pm" },
        ],
      },
    ]);
  });

  it("reads a plan once", async () => {
    const { asked, songsOn } = setup({
      may: { data: TWO_SERVICES },
      june: { data: [] },
    });
    await songsOn("may");
    await songsOn("may", "june");
    expect(asked).toStrictEqual(["may", "june"]);
  });

  it("answers null, not an empty order, for one it can't read in full", async () => {
    const [song] = [row("song", "River", 1)];
    const { songsOn } = setup({
      long: {
        data: [song],
        links: {
          next: "https://api.planningcenteronline.com/services/v2/service_types/sunday/plans/long/items?offset=100",
        },
      },
      vague: { data: [{ ...song, relationships: undefined }] },
      empty: { data: [] },
    });
    await expect(
      songsOn("gone", "long", "vague", "empty")
    ).resolves.toStrictEqual([
      { planId: "gone", songs: null },
      { planId: "long", songs: null },
      { planId: "vague", songs: null },
      { planId: "empty", songs: [] },
    ]);
  });
});
