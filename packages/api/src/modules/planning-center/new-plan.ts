/** What a new plan can start from, and creating it. */
import { toPlans } from "@pcobooster/api/modules/planning-center/get-plans";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterPlansService } from "@pcobooster/api/planning-center/services/plans-service";
import type {
  CreatedPlan,
  CreatePlanInput,
  PlanHistoryPage,
  PlanTemplate,
} from "@pcobooster/contracts/http/catalog";
import {
  isNonEmptyString,
  isNumber,
} from "@pcobooster/planning-center-models/json";
import { Effect } from "effect";

/** One page of a service type's plans, latest first. */
export const getPlanHistory = (
  serviceTypeId: string,
  offset: number,
  plansService: Pick<PlanningCenterPlansService, "getPlanHistoryPage">
): Effect.Effect<PlanHistoryPage, PlanningCenterError> =>
  Effect.map(
    plansService.getPlanHistoryPage(serviceTypeId, offset),
    ({ data, nextOffset }) => ({
      plans: toPlans(data).toReversed(),
      nextOffset,
    })
  );

export const getPlanTemplates = (
  serviceTypeId: string,
  plansService: Pick<PlanningCenterPlansService, "getPlanTemplates">
): Effect.Effect<PlanTemplate[], PlanningCenterError> =>
  Effect.map(plansService.getPlanTemplates(serviceTypeId), (templates) =>
    templates
      .flatMap(({ id, attributes }) =>
        isNonEmptyString(attributes.name) ? [{ id, name: attributes.name }] : []
      )
      .toSorted((left, right) => left.name.localeCompare(right.name))
  );

const TIME_COUNTS = [
  "service_time_count",
  "rehearsal_time_count",
  "other_time_count",
] as const;

export const createPlan = (
  { serviceTypeId, date, source }: CreatePlanInput,
  plansService: Pick<PlanningCenterPlansService, "createPlan">
): Effect.Effect<CreatedPlan, PlanningCenterError> =>
  Effect.flatMap(
    plansService.createPlan(serviceTypeId, date, source),
    (plan) =>
      plan === null
        ? Effect.die(
            new Error("Planning Center answered without the plan it created")
          )
        : Effect.succeed({
            id: plan.id,
            hasTimes: TIME_COUNTS.some((name) => {
              const count = plan.attributes[name];
              return isNumber(count) && count > 0;
            }),
          })
  );
