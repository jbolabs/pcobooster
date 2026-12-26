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
  /** How many slots; one when absent. */
  count?: number;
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

/** Opens the first spots of a position that has none on this plan. */
const openFirstSpots = (
  {
    serviceTypeId,
    planId,
    teamId,
    positionName,
    count = 1,
  }: AdjustNeededPositionsInput,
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
      { teamId, positionId: position.id, quantity: count }
    );
    return { openCount: count };
  });

/**
 * Adds or removes a position's open slots. Planning Center keeps them as needed-position
 * records (one per time or time preference), so this adds to the first record and removes from
 * the last back, deleting each record whose last slot goes. Adding to a position without a
 * record makes its first one.
 */
export const adjustNeededPositions = (
  input: AdjustNeededPositionsInput,
  dependencies: NeededPositionsDependencies
): Effect.Effect<{ openCount: number }, PlanningCenterError | InvalidInput> =>
  Effect.gen(function* adjustOpenSlots() {
    const { catalogService } = dependencies;
    const { serviceTypeId, planId, count = 1 } = input;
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

    if (input.change === "add") {
      const [first] = records;
      if (first === undefined) {
        return yield* openFirstSpots(input, dependencies);
      }
      yield* catalogService.updateServiceTypePlanNeededPositionQuantity(
        serviceTypeId,
        planId,
        first.id,
        quantityOf(first) + count
      );
      return { openCount: openCount + count };
    }

    let left = count;
    for (const record of records.toReversed()) {
      if (left === 0) {
        break;
      }
      const removed = Math.min(left, quantityOf(record));
      const quantity = quantityOf(record) - removed;
      left -= removed;
      yield* quantity > 0
        ? catalogService.updateServiceTypePlanNeededPositionQuantity(
            serviceTypeId,
            planId,
            record.id,
            quantity
          )
        : catalogService.deleteServiceTypePlanNeededPosition(
            serviceTypeId,
            planId,
            record.id
          );
    }
    return { openCount: openCount - (count - left) };
  });
