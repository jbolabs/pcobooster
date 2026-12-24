import { getPlanLive } from "@pcobooster/api/modules/planning-center/get-plan-live";
import { createBasicPlanningCenterClient } from "@pcobooster/api/planning-center/core-client";
import { PlanningCenterPlanItemsService } from "@pcobooster/api/planning-center/services/plan-items-service";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import { testPlanningCenterToken } from "@pcobooster/api/testing/server";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Shaped like the sandbox's answer on 2026-12-24, part way through a first service. */
const itemTime = (
  id: string,
  itemId: string,
  attributes: {
    live_start_at: string | null;
    live_end_at: string | null;
    exclude: boolean;
  }
) => ({
  type: "ItemTime",
  id,
  attributes,
  relationships: {
    item: { data: { type: "Item", id: itemId } },
    plan_time: { data: { type: "PlanTime", id: "234372702" } },
  },
});

describe(getPlanLive, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime("2026-12-24T18:28:00Z");
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads what LIVE has recorded without opening LIVE", async () => {
    const requested: string[] = [];
    const reader = new PlanningCenterPlanItemsService(
      createBasicPlanningCenterClient(
        testPlanningCenterToken,
        httpClientFor(async (input) => {
          requested.push(new URL(new Request(input).url).pathname);
          return await Promise.resolve(
            Response.json({
              data: [
                { type: "Item", id: "song", attributes: { sequence: 1 } },
                { type: "Item", id: "message", attributes: { sequence: 2 } },
                { type: "Item", id: "encore", attributes: { sequence: 3 } },
              ],
              included: [
                itemTime("1", "song", {
                  live_start_at: "2026-12-24T18:27:51Z",
                  live_end_at: "2026-12-24T18:27:52Z",
                  exclude: false,
                }),
                itemTime("2", "message", {
                  live_start_at: "2026-12-24T18:27:52Z",
                  live_end_at: null,
                  exclude: false,
                }),
                itemTime("3", "encore", {
                  live_start_at: null,
                  live_end_at: null,
                  exclude: true,
                }),
              ],
            })
          );
        })
      )
    );

    await expect(
      Effect.runPromise(getPlanLive("st-1", "plan-1", reader))
    ).resolves.toStrictEqual({
      readAt: new Date("2026-12-24T18:28:00Z"),
      itemTimes: [
        {
          itemId: "song",
          planTimeId: "234372702",
          startedAt: new Date("2026-12-24T18:27:51Z"),
          endedAt: new Date("2026-12-24T18:27:52Z"),
          excluded: false,
        },
        {
          itemId: "message",
          planTimeId: "234372702",
          startedAt: new Date("2026-12-24T18:27:52Z"),
          endedAt: null,
          excluded: false,
        },
        {
          itemId: "encore",
          planTimeId: "234372702",
          startedAt: null,
          endedAt: null,
          excluded: true,
        },
      ],
    });
    // Planning Center creates records when a plan's `live` resource is read.
    expect(requested).toStrictEqual([
      "/services/v2/service_types/st-1/plans/plan-1/items",
    ]);
  });
});
