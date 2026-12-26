import { adjustNeededPositions } from "@pcobooster/api/modules/planning-center/adjust-needed-positions";
import type { NeededPositionsDependencies } from "@pcobooster/api/modules/planning-center/adjust-needed-positions";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { describe, expect, it, vi } from "vitest";

const needed = (
  id: string,
  teamId: string,
  positionName: string,
  quantity: number
): PCResource => ({
  id,
  type: "NeededPosition",
  attributes: { quantity, team_position_name: positionName },
  relationships: { team: { data: { type: "Team", id: teamId } } },
});

type CatalogService = NeededPositionsDependencies["catalogService"];

const teamPosition = (id: string, name: string): PCResource => ({
  id,
  type: "TeamPosition",
  attributes: { name },
  relationships: { team: { data: { type: "Team", id: "team-av" } } },
});

const createFixture = (
  records: PCResource[],
  scheduleTo: "plan" | "time" = "plan"
) => {
  const catalogService = {
    invalidateNeededPositionsCache:
      vi.fn<CatalogService["invalidateNeededPositionsCache"]>(),
    getServiceTypePlanNeededPositionsWithTeams: vi.fn<
      CatalogService["getServiceTypePlanNeededPositionsWithTeams"]
    >(() => Effect.succeed({ data: records, included: [] })),
    getServiceTypeTeamPositionsWithTeams: vi.fn<
      CatalogService["getServiceTypeTeamPositionsWithTeams"]
    >(() =>
      Effect.succeed({
        data: [
          teamPosition("pos-2", "Camera 2"),
          teamPosition("pos-1", "Camera 1"),
        ],
        included: [
          {
            id: "team-av",
            type: "Team",
            attributes: { name: "AV", schedule_to: scheduleTo },
          },
        ],
      })
    ),
    createServiceTypePlanNeededPosition: vi.fn<
      CatalogService["createServiceTypePlanNeededPosition"]
    >(() => Effect.succeed("np-new")),
    updateServiceTypePlanNeededPositionQuantity: vi.fn<
      CatalogService["updateServiceTypePlanNeededPositionQuantity"]
    >(() => Effect.void),
    deleteServiceTypePlanNeededPosition: vi.fn<
      CatalogService["deleteServiceTypePlanNeededPosition"]
    >(() => Effect.void),
  } satisfies CatalogService;
  return { dependencies: { catalogService }, catalogService };
};

const camera = {
  serviceTypeId: "st-1",
  planId: "plan-1",
  teamId: "team-av",
  positionName: "Camera 1",
};

describe(adjustNeededPositions, () => {
  it("adds an open slot to the position's first record", async () => {
    const { dependencies, catalogService } = createFixture([
      needed("np-1", "team-av", "Camera 1", 1),
      needed("np-2", "team-av", "camera 1 ", 2),
      needed("np-3", "team-band", "Camera 1", 4),
    ]);

    const result = await Effect.runPromise(
      adjustNeededPositions({ ...camera, change: "add" }, dependencies)
    );

    expect(result).toStrictEqual({ openCount: 4 });
    expect(
      catalogService.updateServiceTypePlanNeededPositionQuantity
    ).toHaveBeenCalledWith("st-1", "plan-1", "np-1", 2);
    expect(catalogService.invalidateNeededPositionsCache).toHaveBeenCalledWith(
      "st-1",
      "plan-1"
    );
  });

  it("removes an open slot from the position's last record", async () => {
    const { dependencies, catalogService } = createFixture([
      needed("np-1", "team-av", "Camera 1", 1),
      needed("np-2", "team-av", "Camera 1", 2),
    ]);

    const result = await Effect.runPromise(
      adjustNeededPositions({ ...camera, change: "remove" }, dependencies)
    );

    expect(result).toStrictEqual({ openCount: 2 });
    expect(
      catalogService.updateServiceTypePlanNeededPositionQuantity
    ).toHaveBeenCalledWith("st-1", "plan-1", "np-2", 1);
    expect(
      catalogService.deleteServiceTypePlanNeededPosition
    ).not.toHaveBeenCalled();
  });

  it("deletes a record when its last open slot goes", async () => {
    const { dependencies, catalogService } = createFixture([
      needed("np-1", "team-av", "Camera 1", 1),
    ]);

    const result = await Effect.runPromise(
      adjustNeededPositions({ ...camera, change: "remove" }, dependencies)
    );

    expect(result).toStrictEqual({ openCount: 0 });
    expect(
      catalogService.deleteServiceTypePlanNeededPosition
    ).toHaveBeenCalledWith("st-1", "plan-1", "np-1");
    expect(
      catalogService.updateServiceTypePlanNeededPositionQuantity
    ).not.toHaveBeenCalled();
  });

  it("removes several open slots, from the last record back", async () => {
    const { dependencies, catalogService } = createFixture([
      needed("np-1", "team-av", "Camera 1", 3),
      needed("np-2", "team-av", "Camera 1", 2),
    ]);

    const result = await Effect.runPromise(
      adjustNeededPositions(
        { ...camera, change: "remove", count: 4 },
        dependencies
      )
    );

    expect(result).toStrictEqual({ openCount: 1 });
    expect(
      catalogService.deleteServiceTypePlanNeededPosition
    ).toHaveBeenCalledWith("st-1", "plan-1", "np-2");
    expect(
      catalogService.updateServiceTypePlanNeededPositionQuantity
    ).toHaveBeenCalledWith("st-1", "plan-1", "np-1", 1);
  });

  it("removes only the slots still open when asked for more", async () => {
    const { dependencies } = createFixture([
      needed("np-1", "team-av", "Camera 1", 2),
    ]);

    const result = await Effect.runPromise(
      adjustNeededPositions(
        { ...camera, change: "remove", count: 5 },
        dependencies
      )
    );

    expect(result).toStrictEqual({ openCount: 0 });
  });

  it("opens the first slot of a position that has none", async () => {
    const { dependencies, catalogService } = createFixture([
      needed("np-1", "team-av", "Camera 2", 1),
      needed("np-2", "team-av", "Camera 1", 0),
    ]);

    const result = await Effect.runPromise(
      adjustNeededPositions({ ...camera, change: "add" }, dependencies)
    );

    expect(result).toStrictEqual({ openCount: 1 });
    expect(
      catalogService.createServiceTypePlanNeededPosition
    ).toHaveBeenCalledWith("st-1", "plan-1", {
      teamId: "team-av",
      positionId: "pos-1",
      quantity: 1,
    });
  });

  it.each([
    {
      refused: "a team scheduled by service time",
      scheduleTo: "time" as const,
      positionName: "Camera 1",
      message:
        "This team is scheduled by service time. Open its first spot in Planning Center.",
    },
    {
      refused: "a name the team doesn’t have",
      scheduleTo: "plan" as const,
      positionName: "Drone",
      message: "Drone isn’t one of this team’s positions in Planning Center.",
    },
  ])(
    "opens no first slot for $refused",
    async ({ scheduleTo, positionName, message }) => {
      const { dependencies, catalogService } = createFixture([], scheduleTo);

      const failure = await Effect.runPromise(
        Effect.flip(
          adjustNeededPositions(
            { ...camera, positionName, change: "add" },
            dependencies
          )
        )
      );

      expect(failure.message).toBe(message);
      expect(
        catalogService.createServiceTypePlanNeededPosition
      ).not.toHaveBeenCalled();
    }
  );

  it("removes nothing when the position has no open slots", async () => {
    const { dependencies, catalogService } = createFixture([]);

    const result = await Effect.runPromise(
      adjustNeededPositions({ ...camera, change: "remove" }, dependencies)
    );

    expect(result).toStrictEqual({ openCount: 0 });
    expect(
      catalogService.deleteServiceTypePlanNeededPosition
    ).not.toHaveBeenCalled();
  });
});
