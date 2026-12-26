import {
  closeSpots,
  openSpots,
  openSpotsOnPlans,
} from "@pcobooster/client/open-spots";
import { makeProductClient } from "@pcobooster/client/product-client";
import { describe, expect, it } from "vitest";

const params = { serviceTypeId: "st", planId: "plan" };

const spots = Array.from({ length: 12 }, (_, index) => ({
  teamId: "band",
  positionId: `p${index + 1}`,
  positionName: `Position ${index + 1}`,
  quantity: 2,
}));

/** A server whose nth answer is `answers[n]`, recording what it was sent. */
const serverAnswering = (answers: readonly (() => Response)[]) => {
  const sent: string[] = [];
  const client = makeProductClient({
    url: "https://api.example",
    client: "web",
    fetch: async (input, init) => {
      const answer = answers[sent.length];
      sent.push(await new Request(input, init).text());
      if (answer === undefined) {
        throw new Error("Unexpected request");
      }
      return answer();
    },
  });
  return { client, sent };
};

const madeFor =
  (positionIds: readonly string[], failed: string[] = []) =>
  () =>
    Response.json({
      opened: positionIds.map((positionId) => ({
        id: `n-${positionId}`,
        positionId,
      })),
      failedPositionIds: failed,
    });

describe(openSpots, () => {
  it("opens more positions than one request takes, and names those refused", async () => {
    const { client, sent } = serverAnswering([
      madeFor(["p1", "p3"], ["p2"]),
      madeFor(["p11", "p12"]),
    ]);
    await expect(openSpots(client, params, spots)).resolves.toStrictEqual({
      openedIds: ["n-p1", "n-p3", "n-p11", "n-p12"],
      openedCount: 8,
      failed: [spots[1]],
    });
    expect(
      sent.map((body) => body.split("positionId").length - 1)
    ).toStrictEqual([10, 2]);
  });

  it("keeps what opened before a request that fails", async () => {
    const { client } = serverAnswering([
      madeFor(["p1"]),
      () => new Response(null, { status: 500 }),
    ]);
    await expect(openSpots(client, params, spots)).resolves.toStrictEqual({
      openedIds: ["n-p1"],
      openedCount: 2,
      failed: [spots[10], spots[11]],
    });
  });
});

describe(openSpotsOnPlans, () => {
  it("goes on to the next plan, and says which didn't get every spot", async () => {
    const { client, sent } = serverAnswering([
      madeFor(["p1"], ["p2"]),
      () => new Response(null, { status: 500 }),
      madeFor(["p1", "p2"]),
    ]);
    await expect(
      openSpotsOnPlans(client, {
        serviceTypeId: "st",
        planIds: ["a", "b", "c"],
        spots: spots.slice(0, 2),
      })
    ).resolves.toStrictEqual(["a", "b"]);
    expect(sent).toHaveLength(3);
  });
});

describe(closeSpots, () => {
  it("takes back every record, a few to a request", async () => {
    const { client, sent } = serverAnswering([
      () => Response.json({ closed: 10 }),
      () => Response.json({ closed: 1 }),
    ]);
    await closeSpots(
      client,
      params,
      Array.from({ length: 11 }, (_, index) => `n${index}`)
    );
    expect(sent.at(-1)).toBe('{"neededPositionIds":["n10"]}');
  });
});
