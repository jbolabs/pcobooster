import { buildSlotKey } from "@pcobooster/api/modules/planning-center/plan-scheduling-context";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterCatalogService } from "@pcobooster/api/planning-center/services/catalog-service";
import { findIncluded } from "@pcobooster/api/planning-center/utils";
import { InvalidInput } from "@pcobooster/contracts/faults/invalid-input";
import { isNumber, isString } from "@pcobooster/planning-center-models/json";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

export interface NeededPositionsDependencies {
  catalogService: Pick<
    PlanningCenterCatalogService,
    | "invalidateNeededPositionsCache"
    | "getServiceTypePlanNeededPositionsWithTeams"
    | "getServiceTypeTeamPositionsWithTeams"
    | "createServiceTypePlanNeededPosition"
    | "updateServiceTypePlanNeededPositionQuantity"
    | "deleteServiceTypePlanNeededPosition"
  >;
}

export interface AdjustNeededPositionsInput {
  serviceTypeId: string;
  planId: string;
  teamId: string;
  positionName: string;
  change: "add" | "remove";
}

export const quantityOf = (record: PCResource): number => {
  const { quantity } = record.attributes;
  return isNumber(quantity) ? quantity : 0;
};

const slotKeyBy = (
  record: PCResource,
  nameAttribute: "name" | "team_position_name"
): string | null => {
  const name = record.attributes[nameAttribute];
  const team = record.relationships?.team?.data;
  return team && !Array.isArray(team) && isString(name)
    ? buildSlotKey(team.id, name)
    : null;
};

/** Which position a record is for; null when it names no team or position. */
export const slotKeyOf = (record: PCResource): string | null =>
  slotKeyBy(record, "team_position_name");

/** Opens the first spot of a position that has none on this plan. */
const openFirstSpot = (
  { serviceTypeId, planId, teamId, positionName }: AdjustNeededPositionsInput,
  { catalogService }: NeededPositionsDependencies
): Effect.Effect<{ openCount: number }, PlanningCenterError | InvalidInput> =>
  Effect.gen(function* openFirst() {
    const { data, included } =
      yield* catalogService.getServiceTypeTeamPositionsWithTeams(serviceTypeId);
    const slotKey = buildSlotKey(teamId, positionName);
    const position = data.find(
      (candidate) => slotKeyBy(candidate, "name") === slotKey
    );
    if (position === undefined) {
      return yield* Effect.fail(
        new InvalidInput({
          message: `${positionName} isn’t one of this team’s positions in Planning Center.`,
        })
      );
    }
    const team = findIncluded(included, "Team", teamId);
    if (team?.attributes.schedule_to === "time") {
      return yield* Effect.fail(
        new InvalidInput({
          message:
            "This team is scheduled by service time. Open its first spot in Planning Center.",
        })
      );
    }
    yield* catalogService.createServiceTypePlanNeededPosition(
      serviceTypeId,
      planId,
      { teamId, positionId: position.id, quantity: 1 }
    );
    return { openCount: 1 };
  });

/**
 * Adds or removes one open slot for a position. Planning Center keeps open slots as
 * needed-position records (one per time or time preference), so this changes the first
 * record when adding and the last when removing, deleting a record whose last slot goes.
 * Adding to a position without a record makes its first one.
 */
export const adjustNeededPositions = (
  input: AdjustNeededPositionsInput,
  dependencies: NeededPositionsDependencies
): Effect.Effect<{ openCount: number }, PlanningCenterError | InvalidInput> =>
  Effect.gen(function* adjustOpenSlots() {
    const { catalogService } = dependencies;
    const { serviceTypeId, planId } = input;
    // Read fresh: a cached count could have been changed in Planning Center since.
    catalogService.invalidateNeededPositionsCache(serviceTypeId, planId);
    const { data } =
      yield* catalogService.getServiceTypePlanNeededPositionsWithTeams(
        serviceTypeId,
        planId
      );
    const slotKey = buildSlotKey(input.teamId, input.positionName);
    const records = data.filter(
      (record) => quantityOf(record) > 0 && slotKeyOf(record) === slotKey
    );
    const openCount = records.reduce(
      (sum, record) => sum + quantityOf(record),
      0
    );

    const target = input.change === "add" ? records[0] : records.at(-1);
    if (target === undefined) {
      return input.change === "add"
        ? yield* openFirstSpot(input, dependencies)
        : { openCount };
    }
    const nextQuantity = quantityOf(target) + (input.change === "add" ? 1 : -1);
    yield* nextQuantity > 0
      ? catalogService.updateServiceTypePlanNeededPositionQuantity(
          serviceTypeId,
          planId,
          target.id,
          nextQuantity
        )
      : catalogService.deleteServiceTypePlanNeededPosition(
          serviceTypeId,
          planId,
          target.id
        );
    return { openCount: openCount + (input.change === "add" ? 1 : -1) };
  });
