/** Naming a plan and the series it belongs to. */
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterPlansService } from "@pcobooster/api/planning-center/services/plans-service";
import type {
  PlanTitles,
  UpdatePlanInput,
} from "@pcobooster/contracts/http/catalog";
import { isString } from "@pcobooster/planning-center-models/json";
import { Effect } from "effect";

/** Changes only the text: a plan already in a series keeps that series and its artwork. */
export const updatePlanTitles = (
  { serviceTypeId, planId, title, seriesTitle }: UpdatePlanInput,
  plansService: Pick<PlanningCenterPlansService, "updatePlan">
): Effect.Effect<PlanTitles, PlanningCenterError> =>
  Effect.map(
    plansService.updatePlan(serviceTypeId, planId, {
      ...(title === undefined ? undefined : { title }),
      ...(seriesTitle === undefined
        ? undefined
        : { series_title: seriesTitle }),
    }),
    ({ attributes }) => ({
      title: isString(attributes.title) ? attributes.title : "",
      seriesTitle: isString(attributes.series_title)
        ? attributes.series_title
        : "",
    })
  );
