/** Taking back a plan that was only just made. */
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterPlansService } from "@pcobooster/api/planning-center/services/plans-service";
import { Conflict } from "@pcobooster/contracts/faults/conflict";
import type { PlanInput } from "@pcobooster/contracts/http/catalog";
import { isNumber, isString } from "@pcobooster/planning-center-models/json";
import { Clock, Effect } from "effect";

/** Longer than Undo shows, for twelve plans deleted one after the other. */
const NEW_PLAN_MS = 10 * 60 * 1000;

const refuse = (reason: string, message: string) =>
  new Conflict({ message, reason });

/**
 * Deletes a plan made in the last minutes. Planning Center keeps no copy, so this reads the plan
 * first and refuses one that is older, or that someone is scheduled on.
 */
export const deleteNewPlan = (
  { serviceTypeId, planId }: PlanInput,
  plansService: Pick<
    PlanningCenterPlansService,
    "deletePlan" | "getPlanForServiceTypeWithSeries"
  >
): Effect.Effect<void, PlanningCenterError | Conflict> =>
  Effect.gen(function* deleteIfNew() {
    const { data } = yield* plansService.getPlanForServiceTypeWithSeries(
      serviceTypeId,
      planId
    );
    const { created_at: createdAt, plan_people_count: people } =
      data.attributes;
    const now = yield* Clock.currentTimeMillis;
    const age = isString(createdAt) ? now - Date.parse(createdAt) : Number.NaN;
    if (!(age < NEW_PLAN_MS)) {
      return yield* refuse(
        "plan-not-new",
        "This plan is no longer new. Delete it in Planning Center instead."
      );
    }
    if (!isNumber(people) || people > 0) {
      return yield* refuse(
        "plan-has-people",
        "Someone is already scheduled on this plan. Delete it in Planning Center instead."
      );
    }
    return yield* plansService.deletePlan(serviceTypeId, planId);
  });
