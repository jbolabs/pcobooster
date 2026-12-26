import { createBasicPlanningCenterClient } from "@pcobooster/api/planning-center/core-client";
import { PlanningCenterPlanItemsService } from "@pcobooster/api/planning-center/services/plan-items-service";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import { testPlanningCenterToken } from "@pcobooster/api/testing/server";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import { setPlanItemLeader } from "./plan-item-leaders";

const ASSIGNMENTS =
  "/services/v2/service_types/st1/plans/p1/items/i1/item_assignments";

const assignment = (id: string, personId: string) => ({
  type: "ItemAssignment",
  id,
  attributes: {},
  relationships: { assignable: { data: { type: "Person", id: personId } } },
});

/** Planning Center holding one item that Lee and Sam lead, recording each write it is sent. */
const planningCenter = () => {
  const writes: { method: string; path: string; body: unknown }[] = [];
  const service = new PlanningCenterPlanItemsService(
    createBasicPlanningCenterClient(
      testPlanningCenterToken,
      httpClientFor(async (input, init) => {
        const request = new Request(input, init);
        const text = await request.text();
        const body: unknown = text === "" ? null : JSON.parse(text);
        if (request.method === "GET") {
          return Response.json({
            data: {
              type: "Item",
              id: "i1",
              attributes: {},
              relationships: {
                item_assignments: {
                  data: [
                    { type: "ItemAssignment", id: "a1" },
                    { type: "ItemAssignment", id: "a2" },
                  ],
                },
              },
            },
            included: [assignment("a1", "lee"), assignment("a2", "sam")],
          });
        }
        const { pathname: path } = new URL(request.url);
        writes.push({ method: request.method, path, body });
        return request.method === "DELETE"
          ? new Response(null, { status: 204 })
          : Response.json({ data: assignment("a3", "ada") });
      })
    )
  );
  return {
    writes,
    set: async (personId: string, leads: boolean) =>
      await Effect.runPromise(
        setPlanItemLeader(
          {
            serviceTypeId: "st1",
            planId: "p1",
            itemId: "i1",
            leader: { kind: "person", id: personId },
            leads,
          },
          service
        )
      ),
  };
};

describe(setPlanItemLeader, () => {
  it("adds a leader beside the others", async () => {
    const { set, writes } = planningCenter();

    await expect(set("ada", true)).resolves.toStrictEqual([
      { kind: "person", id: "lee" },
      { kind: "person", id: "sam" },
      { kind: "person", id: "ada" },
    ]);
    expect(writes).toStrictEqual([
      {
        method: "POST",
        path: ASSIGNMENTS,
        body: {
          data: {
            type: "ItemAssignment",
            attributes: { assignable_type: "Person", assignable_id: "ada" },
          },
        },
      },
    ]);
  });

  it("takes off only the leader named", async () => {
    const { set, writes } = planningCenter();

    await expect(set("lee", false)).resolves.toStrictEqual([
      { kind: "person", id: "sam" },
    ]);
    expect(writes).toStrictEqual([
      { method: "DELETE", path: `${ASSIGNMENTS}/a1`, body: null },
    ]);
  });

  it("doesn't list someone twice who already leads", async () => {
    const { set, writes } = planningCenter();

    await expect(set("sam", true)).resolves.toStrictEqual([
      { kind: "person", id: "lee" },
      { kind: "person", id: "sam" },
    ]);
    expect(writes).toHaveLength(0);
  });
});
