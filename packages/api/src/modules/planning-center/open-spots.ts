import { moduleLog } from "@pcobooster/api/logging";
import {
  quantityOf,
  slotKeyOf,
} from "@pcobooster/api/modules/planning-center/adjust-needed-positions";
import { buildSlotKey } from "@pcobooster/api/modules/planning-center/plan-scheduling-context";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import {
  describePlanningCenterCause,
  isRecoverablePlanningCenterCause,
} from "@pcobooster/api/planning-center/recover-failure";
import type { PlanningCenterCatalogService } from "@pcobooster/api/planning-center/services/catalog-service";
import type {
  NeededPositionsCloseInput,
  NeededPositionsOpenInput,
  NeededPositionsOpenOutput,
} from "@pcobooster/contracts/http/needed-positions";
import { Effect, Exit } from "effect";

const log = moduleLog("module/open-spots");

export interface OpenSpotsDependencies {
  catalogService: Pick<
    PlanningCenterCatalogService,
    | "invalidateNeededPositionsCache"
    | "getServiceTypePlanNeededPositionsWithTeams"
    | "createServiceTypePlanNeededPosition"
    | "deleteServiceTypePlanNeededPosition"
  >;
}

/**
 * Opens spots for each position that has none, one write at a time. One that has some is left
 * alone, so asking again never doubles them. A position Planning Center refuses doesn't stop the
 * rest; a spent request limit does, and what was opened by then is still reported so that it can
 * be taken back.
 */
export const openSpots = (
  { serviceTypeId, planId, positions }: NeededPositionsOpenInput,
  { catalogService }: OpenSpotsDependencies
): Effect.Effect<NeededPositionsOpenOutput, PlanningCenterError> =>
  Effect.gen(function* openMissingSpots() {
    // Read fresh: spots could have been opened in Planning Center since.
    catalogService.invalidateNeededPositionsCache(serviceTypeId, planId);
    const { data } =
      yield* catalogService.getServiceTypePlanNeededPositionsWithTeams(
        serviceTypeId,
        planId
      );
    const alreadyOpen = new Set(
      data.map((record) => (quantityOf(record) > 0 ? slotKeyOf(record) : null))
    );
    const missing = positions.filter(
      ({ teamId, positionName }) =>
        !alreadyOpen.has(buildSlotKey(teamId, positionName))
    );
    const opened: NeededPositionsOpenOutput["opened"] = [];
    const failedPositionIds: string[] = [];
    for (const [index, position] of missing.entries()) {
      const exit = yield* Effect.exit(
        catalogService.createServiceTypePlanNeededPosition(
          serviceTypeId,
          planId,
          position
        )
      );
      if (Exit.isSuccess(exit)) {
        opened.push({ id: exit.value, positionId: position.positionId });
        continue;
      }
      const goesOn = isRecoverablePlanningCenterCause(exit.cause, [
        "not-found",
        "provider-failure",
        "unusable-response",
      ]);
      if (!goesOn && opened.length === 0) {
        return yield* Effect.failCause(exit.cause);
      }
      yield* log.warn("Could not open spots for a position", {
        planId,
        positionId: position.positionId,
        stopped: !goesOn,
        error: describePlanningCenterCause(exit.cause),
      });
      if (!goesOn) {
        failedPositionIds.push(
          ...missing.slice(index).map(({ positionId }) => positionId)
        );
        break;
      }
      failedPositionIds.push(position.positionId);
    }
    return { opened, failedPositionIds };
  });

/** Deletes open-spot records; one that is already gone counts as closed. */
export const closeSpots = (
  { serviceTypeId, planId, neededPositionIds }: NeededPositionsCloseInput,
  { catalogService }: Pick<OpenSpotsDependencies, "catalogService">
): Effect.Effect<{ closed: number }, PlanningCenterError> =>
  Effect.as(
    Effect.forEach(
      neededPositionIds,
      (id) =>
        catalogService.deleteServiceTypePlanNeededPosition(
          serviceTypeId,
          planId,
          id
        ),
      { discard: true }
    ),
    { closed: neededPositionIds.length }
  );
