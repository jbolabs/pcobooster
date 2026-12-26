import { readItemAssignments } from "@pcobooster/api/modules/planning-center/plan-items-shared";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterPlanItemsService } from "@pcobooster/api/planning-center/services/plan-items-service";
import type { PlanItemsSetLeaderInput } from "@pcobooster/contracts/http/plan-items";
import { isSameLeader } from "@pcobooster/planning-center-models/item-leaders";
import type { PlanItemLeader } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

/**
 * Puts one leader on an item or takes them off, leaving the others alone. The item's current
 * leaders are read first: a browser's copy may be behind, and adding someone twice would list
 * them twice.
 */
export const setPlanItemLeader = (
  input: PlanItemsSetLeaderInput,
  planItemsService: Pick<
    PlanningCenterPlanItemsService,
    "getPlanItem" | "createItemAssignment" | "deleteItemAssignment"
  >
): Effect.Effect<PlanItemLeader[], PlanningCenterError> =>
  Effect.gen(function* setLeader() {
    const { data, included } = yield* planItemsService.getPlanItem(
      input.serviceTypeId,
      input.planId,
      input.itemId
    );
    const assignments = readItemAssignments(data, included);
    const theirs = assignments.filter(({ leader }) =>
      isSameLeader(leader, input.leader)
    );
    const others = assignments.flatMap(({ leader }) =>
      isSameLeader(leader, input.leader) ? [] : [leader]
    );
    if (!input.leads) {
      yield* Effect.forEach(
        theirs,
        ({ id }) => planItemsService.deleteItemAssignment(input, id),
        { discard: true }
      );
      return others;
    }
    if (theirs.length === 0) {
      yield* planItemsService.createItemAssignment(input, input.leader);
    }
    return [...others, input.leader];
  });
