import {
  closeSpots,
  openSpots,
} from "@pcobooster/api/modules/planning-center/open-spots";
import type { OpenSpotsDependencies } from "@pcobooster/api/modules/planning-center/open-spots";
import { PlanningCenterApiError } from "@pcobooster/api/planning-center/api-error";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const plan = { serviceTypeId: "st-1", planId: "plan-1" };

const NAMES = new Map([
  ["p1", "Drums"],
  ["p2", "Keys"],
  ["p3", "Vocals"],
]);

const asked = (positionId: string, quantity = 1) => ({
  teamId: "band",
  positionId,
  positionName: NAMES.get(positionId) ?? positionId,
  quantity,
});

/** A plan in Planning Center, which answers `refusals` for the positions it names. */
const planWith = (
  already: Readonly<Record<string, number>>,
  refusals: Readonly<Record<string, number>> = {}
) => {
  const spots = new Map<string, { name: string; quantity: number }>(
    Object.entries(already).map(([name, quantity]) => [
      `old-${name}`,
      { name, quantity },
    ])
  );
  const catalogService: OpenSpotsDependencies["catalogService"] = {
    invalidateNeededPositionsCache: () => {
      // Every read here is fresh.
    },
    getServiceTypePlanNeededPositionsWithTeams: () =>
      Effect.sync(() => ({
        data: [...spots].map(([id, { name, quantity }]): PCResource => ({
          id,
          type: "NeededPosition",
          attributes: { quantity, team_position_name: name },
          relationships: { team: { data: { type: "Team", id: "band" } } },
        })),
        included: [],
      })),
    createServiceTypePlanNeededPosition: (
      _serviceTypeId,
      _planId,
      { positionId, quantity }
    ) => {
      const status = refusals[positionId];
      if (status !== undefined) {
        return Effect.fail(
          new PlanningCenterApiError({ status, message: "Refused" })
        );
      }
      const id = `new-${positionId}`;
      spots.set(id, { name: NAMES.get(positionId) ?? positionId, quantity });
      return Effect.succeed(id);
    },
    deleteServiceTypePlanNeededPosition: (_serviceTypeId, _planId, id) =>
      Effect.sync(() => {
        spots.delete(id);
      }),
  };
  const open = async (...positions: ReturnType<typeof asked>[]) =>
    await Effect.runPromise(
      openSpots({ ...plan, positions }, { catalogService })
    );
  const onPlan = () =>
    Object.fromEntries(
      [...spots.values()].map(({ name, quantity }) => [name, quantity])
    );
  return { catalogService, open, onPlan };
};

describe(openSpots, () => {
  it("opens each position's spots, and closing them puts the plan back", async () => {
    const { catalogService, open, onPlan } = planWith({});
    const { opened, failedPositionIds } = await open(
      asked("p1"),
      asked("p3", 3)
    );
    expect(failedPositionIds).toStrictEqual([]);
    expect(onPlan()).toStrictEqual({ Drums: 1, Vocals: 3 });

    const closed = await Effect.runPromise(
      closeSpots(
        { ...plan, neededPositionIds: opened.map(({ id }) => id) },
        { catalogService }
      )
    );
    expect(closed).toStrictEqual({ closed: 2 });
    expect(onPlan()).toStrictEqual({});
  });

  it("leaves a position that already has open spots as it is", async () => {
    const { open, onPlan } = planWith({ Drums: 2 });
    await expect(open(asked("p1"), asked("p2"))).resolves.toStrictEqual({
      opened: [{ id: "new-p2", positionId: "p2" }],
      failedPositionIds: [],
    });
    expect(onPlan()).toStrictEqual({ Drums: 2, Keys: 1 });
  });

  it("goes on after a position Planning Center refuses, and says which", async () => {
    const { open, onPlan } = planWith({}, { p2: 422 });
    await expect(
      open(asked("p1"), asked("p2"), asked("p3"))
    ).resolves.toStrictEqual({
      opened: [
        { id: "new-p1", positionId: "p1" },
        { id: "new-p3", positionId: "p3" },
      ],
      failedPositionIds: ["p2"],
    });
    expect(onPlan()).toStrictEqual({ Drums: 1, Vocals: 1 });
  });

  it("stops at the rate limit, and still reports what it opened", async () => {
    const { open } = planWith({}, { p2: 429 });
    await expect(
      open(asked("p1"), asked("p2"), asked("p3"))
    ).resolves.toStrictEqual({
      opened: [{ id: "new-p1", positionId: "p1" }],
      failedPositionIds: ["p2", "p3"],
    });
  });

  it("fails when the rate limit comes before anything opened", async () => {
    const { open } = planWith({}, { p1: 429 });
    await expect(open(asked("p1"), asked("p2"))).rejects.toThrow("Refused");
  });
});
