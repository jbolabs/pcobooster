/** Taking back a plan just made, through the API Worker's router over a fake Planning Center. */
import {
  createPlanningCenterReadCaches,
  createPlanningCenterServices,
} from "@pcobooster/api/planning-center/services/factory";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import { testServer } from "@pcobooster/api/testing/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { serveHttpForTest } from "./test-http";

const NOW = "2027-01-02T18:00:00Z";

/** A plan with this many people on it, made at `createdAt`. */
const setup = (createdAt: string, people: number) => {
  const deleted: string[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    await Promise.resolve();
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    if (init?.method === "DELETE") {
      deleted.push(pathname);
      return new Response(null, { status: 204 });
    }
    return Response.json({
      data: {
        type: "Plan",
        id: "31",
        attributes: { created_at: createdAt, plan_people_count: people },
      },
    });
  };
  const services = createPlanningCenterServices(
    "new-plan-test-token",
    "America/Los_Angeles",
    httpClientFor(fetch),
    createPlanningCenterReadCaches(null)
  );
  const { client } = serveHttpForTest({
    server: testServer(),
    access: {
      authorize: async () => {
        await Promise.resolve();
        return {
          kind: "account",
          userId: "user-1",
          accessToken: "new-plan-test-token",
          accountId: "account-1",
          account: { id: "account-1", accountId: "me-7" },
          scopes: ["services"],
        };
      },
      createServices: () => services,
      presentationMode: () => false,
      presentationSeed: "test-seed",
    },
  });
  const undo = async () =>
    await client().run((api) =>
      api.catalog.deleteNewPlan({
        params: { serviceTypeId: "7", planId: "31" },
      })
    );
  return { deleted, undo };
};

describe("undoing a new plan", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("deletes a plan made a moment ago", async () => {
    const { deleted, undo } = setup("2027-01-02T17:59:50Z", 0);
    await undo();
    expect(deleted).toStrictEqual(["/services/v2/service_types/7/plans/31"]);
  });

  it.each([
    [
      "made an hour ago",
      "2027-01-02T17:00:00Z",
      0,
      "This plan is no longer new.",
    ],
    [
      "with someone on it",
      "2027-01-02T17:59:50Z",
      1,
      "Someone is already scheduled on this plan.",
    ],
    ["without a creation time", "", 0, "This plan is no longer new."],
  ])("keeps a plan %s", async (_name, createdAt, people, reason) => {
    const { deleted, undo } = setup(createdAt, people);
    await expect(undo()).rejects.toMatchObject({
      message: `${reason} Delete it in Planning Center instead.`,
    });
    expect(deleted).toStrictEqual([]);
  });
});
