import {
  createPlan,
  getPlanHistory,
  getPlanTemplates,
} from "@pcobooster/api/modules/planning-center/new-plan";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const planResource = (
  id: string,
  attributes: PCResource["attributes"]
): PCResource => ({ id, type: "Plan", attributes });

const template = (id: string, name: string | null): PCResource => ({
  id,
  type: "PlanTemplate",
  attributes: { name },
});

const createWith = async (plan: PCResource) =>
  await Effect.runPromise(
    createPlan(
      { serviceTypeId: "st-1", date: "2027-03-28" },
      { createPlan: () => Effect.succeed(plan) }
    )
  );

describe(getPlanHistory, () => {
  it("lists the latest plan first and says where the next page starts", async () => {
    const page = await Effect.runPromise(
      getPlanHistory("st-1", 0, {
        getPlanHistoryPage: () =>
          Effect.succeed({
            data: [
              planResource("easter", { sort_date: "2026-04-05T10:00:00Z" }),
              planResource("palm", { sort_date: "2026-03-29T10:00:00Z" }),
            ],
            included: [],
            nextOffset: 100,
          }),
      })
    );

    expect(page.plans.map(({ id }) => id)).toStrictEqual(["easter", "palm"]);
    expect(page.nextOffset).toBe(100);
  });
});

describe(getPlanTemplates, () => {
  it("lists templates by name and leaves out the unnamed", async () => {
    await expect(
      Effect.runPromise(
        getPlanTemplates("st-1", {
          getPlanTemplates: () =>
            Effect.succeed([
              template("t-1", "Communion"),
              template("t-2", null),
              template("t-3", "Baptism"),
            ]),
        })
      )
    ).resolves.toStrictEqual([
      { id: "t-3", name: "Baptism" },
      { id: "t-1", name: "Communion" },
    ]);
  });
});

describe(createPlan, () => {
  it("reports the times Planning Center gave the plan", async () => {
    await expect(
      createWith(
        planResource("new", { service_time_count: 2, rehearsal_time_count: 1 })
      )
    ).resolves.toStrictEqual({ id: "new", hasTimes: true });
  });

  it("reports a plan left without times", async () => {
    await expect(
      createWith(
        planResource("new", {
          service_time_count: 0,
          rehearsal_time_count: 0,
          other_time_count: 0,
        })
      )
    ).resolves.toStrictEqual({ id: "new", hasTimes: false });
  });
});
