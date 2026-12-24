/** The signed-in person's own schedule writes, through the API Worker's router over a fake Planning Center. */
import type { ActivityEventInput } from "@pcobooster/api/db/activity-events";
import {
  createPlanningCenterReadCaches,
  createPlanningCenterServices,
} from "@pcobooster/api/planning-center/services/factory";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import {
  testPlanningCenterToken,
  testServer,
  testServerConfig,
} from "@pcobooster/api/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { serveHttpForTest } from "./test-http";

const setup = () => {
  const writes: string[] = [];
  const recorded: ActivityEventInput[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    await Promise.resolve();
    const url = new URL(input instanceof Request ? input.url : input);
    const method = init?.method ?? "GET";
    if (method !== "GET") {
      writes.push(`${method} ${url.pathname}`);
      return url.pathname.includes("/schedules/gone/")
        ? Response.json({ errors: [] }, { status: 404 })
        : Response.json({
            data: { type: "Blockout", id: "blockout-1", attributes: {} },
          });
    }
    return url.pathname.endsWith("/me")
      ? Response.json({ data: { type: "Person", id: "me-7", attributes: {} } })
      : Response.json({
          data: {
            type: "Organization",
            id: "org-1",
            attributes: { time_zone: "America/Los_Angeles" },
          },
        });
  };
  // The local stage signs in as the token's own person, read outside the request's services.
  vi.stubGlobal("fetch", fetch);
  const services = createPlanningCenterServices(
    "my-schedule-test-token",
    "America/Los_Angeles",
    httpClientFor(fetch),
    createPlanningCenterReadCaches(null)
  );
  const { client } = serveHttpForTest({
    server: testServer({
      config: {
        ...testServerConfig(),
        devAuthBypass: true,
        localPlanningCenterToken: testPlanningCenterToken,
      },
    }),
    access: {
      authorize: async () => {
        await Promise.resolve();
        return {
          kind: "account",
          userId: "user-1",
          accessToken: "my-schedule-test-token",
          accountId: "account-1",
          account: { id: "account-1", accountId: "me-7" },
          scopes: ["services"],
        };
      },
      createServices: () => services,
      presentationMode: () => false,
      presentationSeed: "test-seed",
    },
    scheduleAudit: {
      recordActivity: async (event) => {
        await Promise.resolve();
        recorded.push(event);
      },
    },
  });
  return { client: client(), writes, recorded };
};

const plan = { serviceTypeId: "service-1", planId: "plan-1" };

describe("my schedule writes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("answers as the signed-in person and audits the answer", async () => {
    const { client, writes, recorded } = setup();
    await client.run((api) =>
      api.mySchedule.answer({
        params: { scheduleId: "42" },
        payload: { ...plan, answer: "decline", reason: "Out of town" },
      })
    );
    expect(writes).toStrictEqual([
      "POST /services/v2/people/me-7/schedules/42/decline",
    ]);
    expect(
      recorded.map(({ eventType, success, planId, metadata }) => ({
        eventType,
        success,
        planId,
        metadata,
      }))
    ).toStrictEqual([
      {
        eventType: "schedule_answer",
        success: true,
        planId: "plan-1",
        metadata: { status: "D" },
      },
    ]);
  });

  it("reports a request that is no longer on the schedule as not found", async () => {
    const { client, recorded } = setup();
    await expect(
      client.run((api) =>
        api.mySchedule.answer({
          params: { scheduleId: "gone" },
          payload: { ...plan, answer: "accept" },
        })
      )
    ).rejects.toMatchObject({ _tag: "NotFound", resource: "schedule" });
    expect(recorded.map(({ errorCode }) => errorCode)).toStrictEqual([
      "NOT_FOUND",
    ]);
  });

  it("blocks days for the signed-in person, and refuses a range that ends before it starts", async () => {
    const { client, writes } = setup();
    const added = await client.run((api) =>
      api.mySchedule.addBlockout({
        payload: { startDay: "2027-01-12", endDay: "2027-01-16" },
      })
    );
    expect(added).toMatchObject({
      id: "blockout-1",
      startDay: "2027-01-12",
      endDay: "2027-01-16",
      allDay: true,
    });
    await expect(
      client.run((api) =>
        api.mySchedule.addBlockout({
          payload: { startDay: "2027-01-16", endDay: "2027-01-12" },
        })
      )
    ).rejects.toMatchObject({ _tag: "InvalidInput" });
    expect(writes).toStrictEqual(["POST /services/v2/people/me-7/blockouts"]);
  });
});
