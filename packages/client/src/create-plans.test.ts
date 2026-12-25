import { createPlansInOrder } from "@pcobooster/client/create-plans";
import { makeProductClient } from "@pcobooster/client/product-client";
import { describe, expect, it } from "vitest";

const DATES = ["2027-03-07", "2027-03-14", "2027-03-21"];

/** A server whose nth answer is `answers[n]`, recording each body it was sent. */
const serverAnswering = (answers: readonly (() => Response)[]) => {
  const bodies: unknown[] = [];
  const client = makeProductClient({
    url: "https://api.example",
    client: "web",
    fetch: async (input, init) => {
      const answer = answers[bodies.length];
      bodies.push(await new Request(input, init).json());
      if (answer === undefined) {
        throw new Error("Unexpected request");
      }
      return answer();
    },
  });
  return { client, bodies };
};

const made =
  (id: string, hasTimes = true) =>
  (): Response =>
    Response.json({ id, hasTimes });

describe(createPlansInOrder, () => {
  it("creates a plan on every date from the same source", async () => {
    const { client, bodies } = serverAnswering([
      made("1"),
      made("2"),
      made("3"),
    ]);
    const source = { kind: "plan" as const, id: "9" };
    await expect(
      createPlansInOrder(client, { serviceTypeId: "st", dates: DATES, source })
    ).resolves.toStrictEqual({
      created: [
        { id: "1", hasTimes: true },
        { id: "2", hasTimes: true },
        { id: "3", hasTimes: true },
      ],
      error: null,
    });
    expect(bodies).toStrictEqual([
      { date: "2027-03-07", source: { kind: "plan", id: "9" } },
      { date: "2027-03-14", source: { kind: "plan", id: "9" } },
      { date: "2027-03-21", source: { kind: "plan", id: "9" } },
    ]);
  });

  it("stops at the first date that fails and keeps what was made", async () => {
    const { client, bodies } = serverAnswering([
      made("1"),
      () => new Response("Bad gateway", { status: 502 }),
      made("3"),
    ]);
    const result = await createPlansInOrder(client, {
      serviceTypeId: "st",
      dates: DATES,
    });
    expect(result.created).toStrictEqual([{ id: "1", hasTimes: true }]);
    expect(result.error).toBeInstanceOf(Error);
    expect(bodies).toHaveLength(2);
  });

  it("makes one plan when Planning Center leaves it without a date", async () => {
    const { client } = serverAnswering([made("1", false), made("2")]);
    await expect(
      createPlansInOrder(client, { serviceTypeId: "st", dates: DATES })
    ).resolves.toStrictEqual({
      created: [{ id: "1", hasTimes: false }],
      error: null,
    });
  });
});
