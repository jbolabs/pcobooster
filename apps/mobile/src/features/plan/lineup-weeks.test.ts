import { makeProductClient } from "@pcobooster/client/product-client";
import { summarizeStaffing } from "@pcobooster/planning-center-models/plan-overview";
import { suggestWeeks } from "@pcobooster/planning-center-models/weeks-lineup";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { makeControlledFixture } from "../../harness/testing/controlled-fixture";
import { loadLineupWeeks, loadWeeksCandidates } from "./lineup-weeks";

const ids = { serviceTypeId: "1101", planId: "881261011" };

const setup = () => ({
  context: {
    client: makeProductClient({
      url: "https://fixtures.invalid",
      client: "expo",
      credentials: "omit",
      fetch: makeControlledFixture().fetch,
    }),
    scope: "test",
  },
  cache: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
});

describe(loadLineupWeeks, () => {
  it("starts at the plan on screen and carries on through the next ones", async () => {
    const { context, cache } = setup();
    const weeks = await loadLineupWeeks(
      context,
      cache,
      ids,
      new Date("2026-10-11T16:00:00.000Z")
    );

    expect(weeks.slice(0, 3).map((week) => week.ids.planId)).toStrictEqual([
      "881261011",
      "881261018",
      "881261025",
    ]);
    expect(weeks[0]?.seats.map((seat) => seat.positionName)).toStrictEqual([
      "Keys",
      "Coffee",
      "Livestream",
    ]);
  });
});

describe("spots a church usually leaves open", () => {
  it("are left out of the lineup, and the plan's own positions stay whole", async () => {
    const { context, cache } = setup();
    const [week] = await loadLineupWeeks(
      context,
      cache,
      ids,
      new Date("2026-10-11T16:00:00.000Z"),
      [{ key: "2204:coffee", filled: 1, asked: 2 }]
    );

    expect(week?.seats.map((seat) => seat.positionName)).toStrictEqual([
      "Keys",
      "Livestream",
    ]);
    expect(summarizeStaffing(week?.groups ?? []).open).toBe(3);
  });
});

describe(loadWeeksCandidates, () => {
  it("finds people for every week, so no one is suggested twice on a plan", async () => {
    const { context, cache } = setup();
    const weeks = await loadLineupWeeks(
      context,
      cache,
      ids,
      new Date("2026-10-11T16:00:00.000Z")
    );
    const plans = await loadWeeksCandidates(context, cache, weeks.slice(0, 2));
    const lineup = suggestWeeks(plans, "America/Los_Angeles");
    const suggested = plans.map(({ seats }) =>
      seats.map(({ key }) => lineup.get(key))
    );

    expect(suggested.map((people) => new Set(people).size)).toStrictEqual([
      3, 6,
    ]);
    expect(suggested.flat()).not.toContain(null);
  });
});
