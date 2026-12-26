import type { PlanItemEdit } from "@pcobooster/planning-center-models/plan-item-edit";
import {
  applyPlanItemDraft,
  replacePlanItem,
} from "@pcobooster/planning-center-models/plan-item-order";
import { mutationOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import {
  applyPlanItemsOptimisticUpdate,
  attemptedPlanItemChange,
  changedPlanItem,
  changePlanItems,
  discardPlanItemsSnapshot,
  failedPlanItemsChange,
  restorePlanItemsSnapshot,
  settlePlanItemsQuery,
} from "@/lib/plan-items-query-state";
import { queryKeys } from "@/lib/query-keys";
import { savePlanItemEdit } from "@/lib/save-plan-item-edit";

interface PlanRef {
  readonly serviceTypeId: string;
  readonly planId: string;
}

/** Writes to one plan's items run one after another. */
export const planItemsScope = ({ serviceTypeId, planId }: PlanRef) => ({
  id: `plan-items:${JSON.stringify([serviceTypeId, planId])}`,
});

/** Changes an item at once, and puts it back if Planning Center refuses. */
export const planItemEditMutationOptions = (
  queryClient: QueryClient,
  plan: PlanRef,
  onRefused?: (edit: PlanItemEdit, error: Error) => void
) => {
  const queryKey = queryKeys.planItems(plan.serviceTypeId, plan.planId);
  return mutationOptions({
    mutationKey: queryKey,
    scope: planItemsScope(plan),
    mutationFn: async (edit: PlanItemEdit) =>
      await savePlanItemEdit(plan, edit),
    onMutate: async ({
      item,
      draft,
      length,
      optimisticArrangement,
      optimisticKey,
    }) => {
      await queryClient.cancelQueries({ queryKey });
      return {
        snapshot: applyPlanItemsOptimisticUpdate(
          queryClient,
          queryKey,
          (current) =>
            replacePlanItem(
              current,
              applyPlanItemDraft(
                item,
                draft,
                length,
                optimisticArrangement,
                optimisticKey
              )
            )
        ),
      };
    },
    onSuccess: (saved) => {
      changePlanItems(queryClient, queryKey, (current = []) =>
        replacePlanItem(current, saved)
      );
    },
    onError: (error, edit, context) => {
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      onRefused?.(edit, error);
    },
    onSettled: (saved, error, { item, draft }, context) => {
      discardPlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      const change =
        saved === undefined
          ? attemptedPlanItemChange(item, draft)
          : changedPlanItem(item, saved);
      settlePlanItemsQuery(
        queryClient,
        queryKey,
        error === null ? change : failedPlanItemsChange(error, change)
      );
    },
  });
};
