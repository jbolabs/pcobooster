import { makeProductClient } from "@pcobooster/client/product-client";
import { buildWeeksPeople } from "@pcobooster/planning-center-models/weeks-people";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { makeControlledFixture } from "../../harness/testing/controlled-fixture";
import { nextPlans } from "../plan/lineup-weeks";
import { planReads } from "../plan/reads";
import { weekLines, weekMark } from "./presentation";

const ZONE = "America/Los_Angeles";
const away = { hours: null };

const person = (rawStatus: string, id = "row") => ({
  teamName: "Band",
  onTeam: true,
  position: { id: "keys", name: "Keys", teamId: "band" },
  person: {
    id: "ana",
    planPersonId: id,
    personId: "ana",
    name: "Ana",
    status: rawStatus === "C" ? ("confirmed" as const) : ("pending" as const),
    rawStatus,
    notification: null,
  },
});

/** A Sunday evening in Los Angeles is Monday in UTC. */
const week = (id: string, dateKey: string) => ({ plan: { id }, dateKey });

describe(weekMark, () => {
  it("shows a missing answer first, then a decline, then time away", () => {
    expect([
      weekMark({ assignments: [person("C")], declined: false }, away),
      weekMark({
        assignments: [person("C"), person("U", "other")],
        declined: false,
      }),
      weekMark({ assignments: [], declined: true }, away),
      weekMark({ assignments: [], declined: false }, away),
      weekMark({ assignments: [], declined: false }),
    ]).toStrictEqual(["confirmed", "pending", "declined", "away", null]);
  });
});

describe(weekLines, () => {
  it("says where someone serves and when they are away, in the church's days", () => {
    const row = {
      person: {
        id: "ana",
        name: "Ana",
        initials: "A",
        photoThumbnailUrl: null,
      },
      served: 1,
      cells: [
        { assignments: [person("U")], declined: false },
        { assignments: [], declined: false },
        { assignments: [], declined: false },
      ],
    };
    const lines = weekLines(
      row,
      [
        {
          week: week("one", "2026-10-05T01:00:00.000Z"),
          away: undefined,
          conflict: undefined,
        },
        {
          week: week("two", "2026-10-12T01:00:00.000Z"),
          away: undefined,
          conflict: undefined,
        },
        {
          week: week("three", "2026-10-19T01:00:00.000Z"),
          away,
          conflict: undefined,
        },
      ],
      ZONE
    );

    expect(
      lines.map(({ date, text, status, assignment }) => [
        date,
        text,
        status,
        assignment !== null,
      ])
    ).toStrictEqual([
      ["Sun, Oct 4", "Keys", "pending", true],
      ["Sun, Oct 18", "Away", null, false],
    ]);
  });
});

describe(nextPlans, () => {
  it("puts the busiest person of the next six plans first", async () => {
    const context = {
      client: makeProductClient({
        url: "https://fixtures.invalid",
        client: "expo",
        credentials: "omit",
        fetch: makeControlledFixture().fetch,
      }),
      scope: "test",
    };
    const cache = new QueryClient();
    const plans = nextPlans(
      await cache.query(planReads.plans(context, "1101")),
      new Date("2026-10-01T17:00:00.000Z")
    );
    const groups = await Promise.all(
      plans.map(
        async ({ plan }) =>
          await cache.query(
            planReads.groups(context, {
              serviceTypeId: "1101",
              planId: plan.id,
              seriesId: plan.seriesId ?? undefined,
            })
          )
      )
    );
    const [first] = buildWeeksPeople("2201", groups, []);

    expect(plans.map(({ plan }) => plan.id)).toStrictEqual([
      "881261004",
      "881261011",
      "881261018",
      "881261025",
      "881261101",
      "881261108",
    ]);
    expect([first?.person.name, first?.served]).toStrictEqual([
      "Frankie Turner",
      3,
    ]);
  });
});
