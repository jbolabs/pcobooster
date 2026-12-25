import {
  planTitlesOf,
  replacedTitles,
} from "@pcobooster/planning-center-models/plan-titles";
import type { PlanTitlesEdit } from "@pcobooster/planning-center-models/plan-titles";
import type { Plan } from "@pcobooster/planning-center-models/types";
import { mutationOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import { planReads } from "./reads";
import type { PlanIds, PlanReadContext } from "./reads";

/** Names a plan and its series, shown at once and put back if Planning Center refuses it. */
export const planTitlesMutation = (
  context: PlanReadContext,
  cache: QueryClient,
  ids: PlanIds
) => {
  const { serviceTypeId, planId } = ids;
  const { queryKey: planKey } = planReads.plan(context, ids);
  const { queryKey: plansKey } = planReads.plans(context, serviceTypeId);
  /** Shows titles in the plan's header and in Services. */
  const show = (edit: PlanTitlesEdit) => {
    const retitle = (plan: Plan): Plan =>
      plan.id === planId ? { ...plan, ...edit } : plan;
    cache.setQueryData(planKey, (plan) => (plan ? retitle(plan) : plan));
    cache.setQueryData(plansKey, (plans) => plans?.map(retitle));
  };
  return mutationOptions({
    // One at a time, so the last thing typed is the one that stays.
    scope: { id: `plan-titles:${context.scope}:${planId}` },
    // Offline fails with a retry instead of waiting out of sight.
    networkMode: "always",
    mutationFn: async (edit: PlanTitlesEdit) =>
      await context.client.run((api) =>
        api.catalog.updatePlan({
          params: { serviceTypeId, planId },
          payload: edit,
        })
      ),
    onMutate: async (edit) => {
      await Promise.all([
        cache.cancelQueries({ queryKey: planKey }),
        cache.cancelQueries({ queryKey: plansKey }),
      ]);
      const plan = cache.getQueryData(planKey);
      show(edit);
      return plan ? replacedTitles(planTitlesOf(plan), edit) : {};
    },
    onError: (_error, _edit, replaced) => {
      if (replaced !== undefined) {
        show(replaced);
      }
    },
    onSettled: () => {
      for (const queryKey of [
        planKey,
        plansKey,
        [context.scope, "catalog.planWindow", serviceTypeId],
        [context.scope, "catalog.adjacentPlans", serviceTypeId],
        [context.scope, "people.myScheduledPlans"],
      ]) {
        void cache.invalidateQueries({ queryKey });
      }
    },
  });
};
