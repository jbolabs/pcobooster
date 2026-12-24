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
import type { JsonObject } from "@pcobooster/planning-center-models/json";
import { afterEach, describe, expect, it, vi } from "vitest";

import { serveHttpForTest } from "./test-http";

/** Answers a read of `/people/me-7/...` by the path's end; `null` is a refusal. */
type Reads = Readonly<Record<string, JsonObject | null>>;

const setup = (reads: Reads = {}) => {
  const writes: string[] = [];
  const recorded: ActivityEventInput[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    await Promise.resolve();
    const url = new URL(input instanceof Request ? input.url : input);
    const method = init?.method ?? "GET";
    if (method !== "GET") {
      writes.push(`${method} ${url.pathname}`);
      return url.pathname.includes("/gone/")
        ? Response.json({ errors: [] }, { status: 404 })
        : Response.json({
            data: { type: "Blockout", id: "blockout-1", attributes: {} },
          });
    }
    const read = reads[url.pathname.split("/me-7/")[1] ?? ""];
    if (read !== undefined) {
      return read === null
        ? Response.json({ errors: [] }, { status: 403 })
        : Response.json(read);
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

const one = (type: string, id: string) => ({ data: { type, id } });

const signup = (id: string, organizationId: string) => ({
  type: "AvailableSignup",
  id,
  attributes: { service_type_name: "Sunday", signups_available: true },
  relationships: {
    organization: one("Organization", organizationId),
    service_type: one("ServiceType", "service-1"),
  },
});

const sheet = (id: string, positionName: string, timeIds: string[]) => ({
  type: "SignupSheet",
  id,
  attributes: {
    team_name: "Band",
    position_name: positionName,
    // The organization's 10:00 AM, which Planning Center labels UTC.
    sort_date: "2027-01-10T10:00:00Z",
  },
  relationships: {
    plan: one("Plan", "plan-1"),
    signup_sheet_metadata: {
      data: timeIds.map((timeId) => ({
        type: "SignupSheetMetadata",
        id: timeId,
      })),
    },
  },
});

const sheetTime = (
  id: string,
  timeType: string,
  startsAt: string,
  conflicts: JsonObject
) => ({
  type: "SignupSheetMetadata",
  id,
  attributes: { time_type: timeType, starts_at: startsAt, conflicts },
});

describe("open spots", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists this church's signup sheets, not a linked church's", async () => {
    const { client } = setup({
      available_signups: {
        data: [signup("mine", "org-1"), signup("linked", "org-2")],
      },
    });
    await expect(
      client.run((api) => api.mySchedule.signups({ query: {} }))
    ).resolves.toStrictEqual({
      signups: [
        {
          id: "mine",
          serviceTypeId: "service-1",
          serviceTypeName: "Sunday",
        },
      ],
      nextOffset: null,
    });
  });

  it("offers no spots to a person whose signup sheets Planning Center refuses", async () => {
    const { client } = setup({ available_signups: null });
    await expect(
      client.run((api) => api.mySchedule.signups({ query: {} }))
    ).resolves.toStrictEqual({ signups: [], nextOffset: null });
  });

  it("dates a spot by its first service, or by its plan when it lists none", async () => {
    const { client } = setup({
      "available_signups/mine/signup_sheets": {
        data: [
          sheet("keys", "Keys", ["rehearsal", "late", "early"]),
          sheet("drums", "Drums", []),
        ],
        included: [
          sheetTime("rehearsal", "rehearsal", "2027-01-08T03:00:00Z", {}),
          sheetTime("late", "service", "2027-01-10T19:00:00Z", {
            blockouts: [],
          }),
          sheetTime("early", "service", "2027-01-10T17:00:00Z", {
            plans: [{ id: "7" }],
          }),
        ],
      },
    });
    const { spots } = await client.run((api) =>
      api.mySchedule.openSpots({ params: { signupId: "mine" }, query: {} })
    );
    expect(spots).toStrictEqual([
      {
        id: "keys",
        planId: "plan-1",
        sortDate: new Date("2027-01-10T17:00:00Z"),
        serviceTimes: [
          new Date("2027-01-10T17:00:00Z"),
          new Date("2027-01-10T19:00:00Z"),
        ],
        assignment: "Band · Keys",
        hasConflict: true,
      },
      {
        id: "drums",
        planId: "plan-1",
        sortDate: new Date("2027-01-10T18:00:00Z"),
        serviceTimes: [],
        assignment: "Band · Drums",
        hasConflict: false,
      },
    ]);
  });

  it("signs up the signed-in person, audits it, and says when the spot is taken", async () => {
    const { client, writes, recorded } = setup();
    await client.run((api) =>
      api.mySchedule.signUp({
        params: { signupId: "mine", spotId: "keys" },
        payload: plan,
      })
    );
    await expect(
      client.run((api) =>
        api.mySchedule.signUp({
          params: { signupId: "mine", spotId: "gone" },
          payload: plan,
        })
      )
    ).rejects.toMatchObject({
      _tag: "NotFound",
      message: "This spot is no longer open.",
    });
    expect(writes).toStrictEqual([
      "POST /services/v2/people/me-7/available_signups/mine/signup_sheets/keys/accept",
      "POST /services/v2/people/me-7/available_signups/mine/signup_sheets/gone/accept",
    ]);
    expect(
      recorded.map(({ eventType, success, planId }) => ({
        eventType,
        success,
        planId,
      }))
    ).toStrictEqual([
      { eventType: "schedule_signup", success: true, planId: "plan-1" },
      { eventType: "schedule_signup", success: false, planId: "plan-1" },
    ]);
  });
});
