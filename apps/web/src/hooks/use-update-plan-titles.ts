import type { PlanTitles } from "@pcobooster/contracts/http/catalog";
import {
  planTitlesOf,
  replacedTitles,
} from "@pcobooster/planning-center-models/plan-titles";
import type { PlanTitlesEdit } from "@pcobooster/planning-center-models/plan-titles";
import type { Plan } from "@pcobooster/planning-center-models/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import { dismissFailedSave, showFailedSave } from "@/lib/failed-save-toast";
import { savedPlanDetails } from "@/lib/plan-cache";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** Shows titles wherever the open plan's header reads them from. */
const showTitles = (
  queryClient: QueryClient,
  serviceTypeId: string,
  planId: string,
  edit: PlanTitlesEdit
) => {
  const retitle = (plan: Plan): Plan =>
    plan.id === planId ? { ...plan, ...edit } : plan;
  queryClient.setQueryData<Plan[]>(queryKeys.plans(serviceTypeId), (plans) =>
    plans?.map(retitle)
  );
  queryClient.setQueryData<Plan | null>(
    queryKeys.planDetails(serviceTypeId, planId),
    (plan) => (plan ? retitle(plan) : plan)
  );
};

/** Names a plan and its series, shown at once and put back if Planning Center refuses it. */
export const useUpdatePlanTitles = (serviceTypeId: string, plan: Plan) => {
  const queryClient = useQueryClient();
  const planId = plan.id;
  const field = `plan-titles:${planId}`;
  const mutation = useMutation<
    PlanTitles,
    Error,
    PlanTitlesEdit,
    { replaced: PlanTitlesEdit }
  >({
    // One at a time, so the last thing typed is the one that stays.
    scope: { id: field },
    mutationFn: async (edit) =>
      await productClient.run((api) =>
        api.catalog.updatePlan({
          params: { serviceTypeId, planId },
          payload: edit,
        })
      ),
    onMutate: async (edit) => {
      dismissFailedSave(field);
      const replaced = replacedTitles(planTitlesOf(plan), edit);
      await Promise.all([
        queryClient.cancelQueries({ queryKey: queryKeys.plans(serviceTypeId) }),
        queryClient.cancelQueries({
          queryKey: queryKeys.planDetails(serviceTypeId, planId),
        }),
      ]);
      showTitles(queryClient, serviceTypeId, planId, edit);
      return { replaced };
    },
    onError: (error, edit, context) => {
      if (context !== undefined) {
        showTitles(queryClient, serviceTypeId, planId, context.replaced);
      }
      showFailedSave({
        field,
        name: "the title",
        error,
        onRetry: () => {
          mutation.mutate(edit);
        },
      });
    },
    onSettled: () => {
      savedPlanDetails.clear(`${serviceTypeId}:${planId}`);
      for (const queryKey of [
        queryKeys.plans(serviceTypeId),
        queryKeys.planDetails(serviceTypeId, planId),
        queryKeys.myScheduledPlans(),
        ["adjacent-plans", serviceTypeId],
        ["past-plans"],
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
  return mutation;
};
