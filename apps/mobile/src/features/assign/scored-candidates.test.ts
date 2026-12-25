import { makeProductClient } from "@pcobooster/client/product-client";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { makeControlledFixture } from "../../harness/testing/controlled-fixture";
import { loadScoredCandidates } from "./scored-candidates";

const slot = {
  serviceTypeId: "1101",
  planId: "881261004",
  teamId: "2201",
  positionId: "3301",
  date: "2026-10-04T16:00:00.000Z",
};

describe(loadScoredCandidates, () => {
  it("scores everyone for each slot and checks people wanted for two slots once", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(makeControlledFixture().fetch);
    const client = makeProductClient({
      url: "https://fixtures.invalid",
      client: "expo",
      credentials: "omit",
      fetch,
    });
    const [first, second] = await loadScoredCandidates(
      { client, scope: "test" },
      new QueryClient({ defaultOptions: { queries: { retry: false } } }),
      [slot, slot]
    );
    const bodies = await Promise.all(
      fetch.mock.calls.map(
        async ([input, init]) => await new Request(input, init).text()
      )
    );

    const avery = first?.find(({ id }) => id === "4100104");
    expect(avery?.tiredness).toBeGreaterThan(0);
    expect(second?.map(({ id }) => id)).toContain("4100104");
    expect(bodies.filter((body) => body.includes('"4100104"'))).toHaveLength(1);
  });
});
