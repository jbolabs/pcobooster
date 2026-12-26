import {
  NO_ORDERS,
  readPastSongs,
  resolvePastSongs,
} from "@pcobooster/client/past-songs";
import type { KnownOrders } from "@pcobooster/client/past-songs";
import { makeProductClient } from "@pcobooster/client/product-client";
import { pastSongsInputSchema } from "@pcobooster/contracts/http/plan-items";
import { lastPlayedBy } from "@pcobooster/planning-center-models/past-songs";
import { QueryClient } from "@tanstack/query-core";
import { Schema } from "effect";
import { describe, expect, it } from "vitest";

const ORDERS_KEY = ["orders"];

/** Grace was listed on three Sundays: only as a backup on the newest, and sung on the others. */
const PLAYS = ["sep", "aug", "jul"].map((planId, index) => ({
  planId,
  serviceTypeId: "sunday",
  serviceTypeName: "Sunday",
  sortDate: new Date(Date.UTC(2026, 8 - index, 6, 17)),
  keyName: null,
  startingKey: null,
  arrangementName: null,
}));
const SEATS = PLAYS.map(({ planId }) => ({
  planId,
  teamName: "Band",
  positionName: "Drums",
}));

const readInput = Schema.decodeUnknownSync(
  Schema.fromJsonString(pastSongsInputSchema)
);

const resolveLast = (known: KnownOrders) =>
  resolvePastSongs([{ entries: PLAYS }], known, (orderOf) =>
    lastPlayedBy("grace", PLAYS, SEATS, orderOf)
  );

describe(readPastSongs, () => {
  it("reads one order after another until it knows, and leaves older ones alone", async () => {
    const queryClient = new QueryClient();
    const client = makeProductClient({
      url: "https://church.invalid",
      client: "web",
      fetch: async (input, init) => {
        const { plans } = readInput(await new Request(input, init).text());
        return Response.json({
          plans: plans.map(({ planId }) => ({
            planId,
            songs: planId === "sep" ? [] : [{ songId: "grace", half: null }],
          })),
        });
      },
    });
    const readNext = async () => {
      const { toRead } = resolveLast(
        queryClient.getQueryData<KnownOrders>(ORDERS_KEY) ?? NO_ORDERS
      );
      await readPastSongs(toRead, {
        queryClient,
        client,
        ordersKey: ORDERS_KEY,
        batchKey: ["batch", ...toRead],
        read: queryClient.query.bind(queryClient),
      });
      return toRead.map(({ planId }) => planId);
    };

    await expect(readNext()).resolves.toStrictEqual(["sep"]);
    await expect(readNext()).resolves.toStrictEqual(["aug"]);

    const { result, toRead } = resolveLast(
      queryClient.getQueryData<KnownOrders>(ORDERS_KEY) ?? NO_ORDERS
    );

    expect(result?.play?.planId).toBe("aug");
    expect(toRead).toStrictEqual([]);
  });
});
