import { makeProductClient } from "@pcobooster/client/product-client";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { makeControlledFixture } from "../../harness/testing/controlled-fixture";
import { loadDateChoices } from "./date-changes";
import { planReads } from "./reads";

describe(loadDateChoices, () => {
  // Andre Watts has the bass on October 25, and already plays drums on this plan.
  it("offers open spots and people who aren't already on this plan", async () => {
    const context = {
      client: makeProductClient({
        url: "https://fixtures.invalid",
        client: "expo",
        credentials: "omit",
        fetch: makeControlledFixture().fetch,
      }),
      scope: "test",
    };
    const cache = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const ids = { serviceTypeId: "1101", planId: "881261011" };
    const date = new Date("2026-10-11T16:00:00.000Z");
    const [band] = await cache.query(planReads.groups(context, ids));
    const bass = band.positions.find(({ name }) => name === "Bass Guitar");
    const drew = bass?.filledPeople?.[0];
    if (bass === undefined || drew === undefined) {
      throw new Error("The fixture needs someone on bass");
    }

    const choices = await loadDateChoices(
      context,
      cache,
      ids,
      { date, position: bass, teamName: "Band" },
      drew.personId ?? drew.id,
      { now: date, timeZone: "America/Los_Angeles" }
    );

    expect(
      choices.map((choice) => [
        choice.planId,
        choice.change.person?.name ?? "Open",
      ])
    ).toStrictEqual([
      ["881261018", "Open"],
      ["881261101", "Isaac Fern"],
      ["881261108", "Open"],
      ["881261115", "Open"],
    ]);
  });
});
