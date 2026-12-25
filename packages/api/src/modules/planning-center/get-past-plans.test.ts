import { getPastPlans } from "@pcobooster/api/modules/planning-center/get-past-plans";
import { PlanningCenterAccounting } from "@pcobooster/api/planning-center/accounting";
import { PlanningCenterRequestAccounting } from "@pcobooster/api/planning-center/request-accounting";
import { PLANNING_CENTER_REQUEST_CAP } from "@pcobooster/api/planning-center/request-budget";
import { countedRead } from "@pcobooster/api/testing/planning-center-requests";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const schedule = (planId: string, position: string): PCResource => ({
  type: "Schedule",
  id: `${planId}-${position}`,
  attributes: {
    status: "C",
    team_name: "Band",
    team_position_name: position,
  },
  relationships: { plan: { data: { type: "Plan", id: planId } } },
});

type Pages = Readonly<Record<string, readonly PCResource[][]>>;

/** Each page is one request; offsets count pages. */
const read = async (personIds: readonly string[], pages: Pages) =>
  await Effect.runPromise(
    getPastPlans(personIds, "2025-12-25", {
      people: {
        getPersonPlansPage: (personId, _after, offset) =>
          countedRead({
            data: pages[personId]?.[offset] ?? [],
            included: [],
            nextOffset:
              offset + 1 < (pages[personId]?.length ?? 0) ? offset + 1 : null,
          }),
      },
    }).pipe(
      Effect.provideService(
        PlanningCenterAccounting,
        new PlanningCenterRequestAccounting({
          requestBudget: PLANNING_CENTER_REQUEST_CAP,
        })
      )
    )
  );

describe(getPastPlans, () => {
  it("joins every page of each person's plans, asking for nobody twice", async () => {
    await expect(
      read(["ana", "ben", "ana"], {
        ana: [[schedule("p2", "Drums")], [schedule("p1", "Bass")]],
      })
    ).resolves.toStrictEqual({
      people: [
        {
          personId: "ana",
          entries: [
            {
              planId: "p2",
              teamName: "Band",
              positionName: "Drums",
              status: "confirmed",
            },
            {
              planId: "p1",
              teamName: "Band",
              positionName: "Bass",
              status: "confirmed",
            },
          ],
        },
        { personId: "ben", entries: [] },
      ],
      deferredPersonIds: [],
    });
  });

  it("defers people past the budget instead of listing a part of their year", async () => {
    const pages = [
      [schedule("p3", "Drums")],
      [schedule("p2", "Drums")],
      [schedule("p1", "Drums")],
    ];
    const personIds = Array.from({ length: 16 }, (_, index) => `p${index}`);
    const { people, deferredPersonIds } = await read(
      personIds,
      Object.fromEntries(personIds.map((id) => [id, pages]))
    );
    expect(deferredPersonIds.length).toBeGreaterThan(0);
    expect(new Set(people.map(({ entries }) => entries.length))).toStrictEqual(
      new Set([3])
    );
  });
});
