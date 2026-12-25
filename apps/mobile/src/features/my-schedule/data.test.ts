/** The My schedule reads and writes over the fixture church, as the screen runs them. */
import { makeProductClient } from "@pcobooster/client/product-client";
import { describe, expect, it } from "vitest";

import { makeFixtureFetch } from "../../harness/fixture-transport";

const setup = () => {
  const client = makeProductClient({
    url: "https://fixtures.invalid",
    client: "expo",
    credentials: "omit",
    fetch: makeFixtureFetch({ latencyMs: 0 }),
  });
  const pending = async () => {
    const { entries } = await client.run((api) =>
      api.people.mySchedule({ query: { offset: 0 } })
    );
    return entries.filter(({ status }) => status === "pending");
  };
  return { client, pending };
};

describe("answering a request", () => {
  it("confirms an accepted one and drops a declined one", async () => {
    const { client, pending } = setup();
    const answer = async (scheduleId: string, choice: "accept" | "decline") =>
      await client.run((api) =>
        api.mySchedule.answer({
          params: { scheduleId },
          // The screen always passes a reason, which is undefined when none was typed.
          payload: {
            answer: choice,
            reason: undefined,
            serviceTypeId: "1101",
            planId: "p",
          },
        })
      );
    await answer("71000002", "accept");
    await answer("71000007", "accept");
    await answer("71000003", "decline");
    const { entries } = await client.run((api) =>
      api.people.mySchedule({ query: { offset: 0 } })
    );
    await expect(pending()).resolves.toHaveLength(0);
    expect(entries.map(({ id, status }) => [id, status])).toStrictEqual([
      ["71000001", "confirmed"],
      ["71000002", "confirmed"],
      ["71000007", "confirmed"],
      ["71000004", "confirmed"],
      ["71000005", "confirmed"],
      ["71000006", "confirmed"],
    ]);
  });
});

describe("blocking days", () => {
  it("declines requests on those days by the organization's calendar", async () => {
    const { client, pending } = setup();
    // Youth Night on Wednesday the 14th, 6:30 PM Pacific, is already the 15th in UTC.
    await client.run((api) =>
      api.mySchedule.addBlockout({
        payload: {
          startDay: "2026-10-12",
          endDay: "2026-10-14",
          reason: undefined,
        },
      })
    );
    const left = await pending();
    expect(left.map(({ id }) => id)).toStrictEqual(["71000002", "71000007"]);
  });
});
