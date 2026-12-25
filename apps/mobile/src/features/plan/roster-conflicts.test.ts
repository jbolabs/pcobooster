import { makeProductClient } from "@pcobooster/client/product-client";
import {
  createRequestScheduler,
  SPECULATIVE_QUIET_MS,
} from "@pcobooster/client/request-scheduler";
import {
  findRosterConflicts,
  rosterConflictLabel,
  scheduledPersonIds,
} from "@pcobooster/planning-center-models/roster-conflicts";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { makeFixtureFetch } from "../../harness/fixture-transport";
import { planReads } from "./reads";
import { rosterBlockouts } from "./roster-conflicts";

describe(rosterBlockouts, () => {
  it("names the hours scheduled people blocked out, once per five minutes", async () => {
    const batches: string[][] = [];
    const fixtureFetch = makeFixtureFetch({ latencyMs: 0 });
    const client = makeProductClient({
      url: "https://fixtures.invalid",
      client: "expo",
      fetch: async (input, init) => {
        const url = new URL(new Request(input, init).url);
        if (url.pathname.endsWith("/blocked-times")) {
          batches.push(url.searchParams.getAll("personIds"));
        }
        return await fixtureFetch(input, init);
      },
    });
    const context = {
      client,
      scheduler: createRequestScheduler({ quietMs: SPECULATIVE_QUIET_MS }),
      scope: "test",
    };
    const cache = new QueryClient();
    const ids = { serviceTypeId: "1101", planId: "881261004" };
    const groups = await cache.query(planReads.groups(context, ids));
    const times = await cache.query(planReads.times(context, ids));
    const read = async (personIds: readonly string[]) =>
      await cache.query(
        rosterBlockouts(context, cache, {
          planId: ids.planId,
          personIds,
          window: {
            from: "2026-10-01T00:00:00.000Z",
            to: "2026-10-06T00:00:00.000Z",
          },
        })
      );
    const personIds = scheduledPersonIds(groups);
    const blockedByPersonId = await read(personIds);
    await read(personIds);
    const conflicts = findRosterConflicts(
      {
        groups,
        times,
        planDate: new Date("2026-10-04T16:00:00.000Z"),
        orgTimeZone: "America/Los_Angeles",
      },
      { blockedByPersonId, otherPlans: [] }
    );

    expect(
      [...conflicts].map(([personId, conflict]) => [
        personId,
        rosterConflictLabel(conflict),
      ])
    ).toStrictEqual([
      ["4100128", "Away until 10 AM"],
      ["4100125", "Blocked out that day"],
    ]);
    expect(batches.map((batch) => batch.length)).toStrictEqual([16]);
  });
});
