import { failureMessage } from "@pcobooster/client/product-client";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  applyPlanItemsOptimisticUpdate,
  changePlanItems,
  discardPlanItemsSnapshot,
  failedPlanItemsChange,
  restorePlanItemsSnapshot,
  settlePlanItemsQuery,
} from "@/lib/plan-items-query-state";
import type {
  PlanItemsChange,
  PlanItemsOptimisticSnapshot,
} from "@/lib/plan-items-query-state";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

export interface SetOrderInput {
  readonly itemId: string;
  /** The song's sections as this plan plays them; Planning Center can't take an empty one. */
  readonly order: readonly string[];
}

const ORDER_CHANGE: PlanItemsChange = {
  kind: "item",
  songIds: [],
  filesChanged: false,
};

const changeItem = (
  items: readonly PlanItem[],
  itemId: string,
  change: (item: PlanItem) => PlanItem
): PlanItem[] =>
  items.map((item) => (item.id === itemId ? change(item) : item));

/** Sets the order of a song's sections for one plan, shown at once and put back if refused. */
export const useSetItemOrder = (
  serviceTypeId: string | null,
  planId: string | null
) => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.planItems(serviceTypeId, planId);
  return useMutation<
    PlanItem,
    Error,
    SetOrderInput,
    { snapshot: PlanItemsOptimisticSnapshot }
  >({
    mutationKey: queryKey,
    // The run sheet's own edits share this scope, so writes to one plan land in order.
    scope: {
      id: `plan-items:${JSON.stringify([serviceTypeId, planId])}`,
    },
    mutationFn: async ({ itemId, order }) => {
      if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
        throw new Error("A service type and plan must be selected.");
      }
      return await productClient.run((api) =>
        api.planItems.update({
          params: { serviceTypeId, planId, itemId },
          payload: { customArrangementSequence: [...order] },
        })
      );
    },
    onMutate: async ({ itemId, order }) => {
      await queryClient.cancelQueries({ queryKey });
      return {
        snapshot: applyPlanItemsOptimisticUpdate(
          queryClient,
          queryKey,
          (current) =>
            changeItem(current, itemId, (item) => ({
              ...item,
              customArrangementSequence: [...order],
            }))
        ),
      };
    },
    onSuccess: ({ customArrangementSequence }, { itemId }) => {
      // Two saved quickly: the first answer doesn't know of the second.
      if (queryClient.isMutating({ mutationKey: queryKey }) === 1) {
        changePlanItems(queryClient, queryKey, (current = []) =>
          changeItem(current, itemId, (item) => ({
            ...item,
            customArrangementSequence,
          }))
        );
      }
    },
    onError: (error, _input, context) => {
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      toast.error(failureMessage(error, "Couldn’t save the order."));
    },
    onSettled: (_item, error, _input, context) => {
      discardPlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      settlePlanItemsQuery(
        queryClient,
        queryKey,
        error === null
          ? ORDER_CHANGE
          : failedPlanItemsChange(error, ORDER_CHANGE)
      );
    },
  });
};
