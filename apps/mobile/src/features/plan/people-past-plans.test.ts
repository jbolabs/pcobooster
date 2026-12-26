import { makeProductClient } from "@pcobooster/client/product-client";
import {
  createRequestScheduler,
  SPECULATIVE_QUIET_MS,
} from "@pcobooster/client/request-scheduler";
import {
  rehearsalLines,
  rehearseFirst,
} from "@pcobooster/planning-center-models/rehearse-first";
import {
  musiciansOf,
  songNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { makeFixtureFetch } from "../../harness/fixture-transport";
import { peoplePastPlansQuery } from "./people-past-plans";
import { planReads } from "./reads";
import { songReads } from "./runsheet/reads";

const ZONE = "America/Los_Angeles";
const TODAY = "2026-10-01";

describe(peoplePastPlansQuery, () => {
  it("tells which songs of the coming Sunday to rehearse first", async () => {
    const context = {
      client: makeProductClient({
        url: "https://fixtures.invalid",
        client: "expo",
        fetch: makeFixtureFetch({ latencyMs: 0 }),
      }),
      scheduler: createRequestScheduler({ quietMs: SPECULATIVE_QUIET_MS }),
      scope: "test",
    };
    const cache = new QueryClient();
    const ids = { serviceTypeId: "1101", planId: "881261004" };
    const items = await cache.query(planReads.items(context, ids));
    const times = await cache.query(planReads.times(context, ids));
    const groups = await cache.query(planReads.groups(context, ids));
    const musicians = musiciansOf(groups, times);
    const personIds = musicians.map(({ personId }) => personId);
    const plans = await cache.query(
      peoplePastPlansQuery(context, cache, personIds)
    );
    const histories = new Map(
      await Promise.all(
        items.flatMap(({ song }) =>
          song === null
            ? []
            : [
                (async () =>
                  [
                    song.id,
                    await cache.query(songReads.schedule(context, song.id)),
                  ] as const)(),
              ]
        )
      )
    );

    const { plans: pastOrders } = await context.client.run((api) =>
      api.planItems.pastSongs({
        payload: { plans: [{ serviceTypeId: "1101", planId: "881260927" }] },
      })
    );
    const orders = new Map(
      pastOrders.map(({ planId, songs }) => [planId, songs])
    );
    const rehearsal = rehearseFirst(
      items,
      histories,
      songNewcomers(
        { items, times, musicians },
        histories,
        { plans, orderOf: (planId) => orders.get(planId) },
        TODAY,
        ZONE
      ),
      { serviceTypeId: "1101", todayKey: TODAY, orgTimeZone: ZONE }
    );
    expect(rehearsal === null ? null : rehearsalLines(rehearsal)).toStrictEqual(
      [
        "Morning Light (G): New to 2 of 6",
        "Open Doors (A to B): New to 2 of 6",
        "Here With Us (E): New to 1 of 6",
      ]
    );
  });
});
