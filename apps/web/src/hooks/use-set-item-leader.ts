import { failureMessage } from "@pcobooster/client/product-client";
import { withLeader } from "@pcobooster/planning-center-models/item-leaders";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type {
  PlanItem,
  PlanItemLeader,
} from "@pcobooster/planning-center-models/types";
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

export interface SetLeaderInput {
  readonly itemId: string;
  readonly leader: PlanItemLeader;
  readonly leads: boolean;
}

const LEADER_CHANGE: PlanItemsChange = {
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

/** Puts someone in charge of an item or takes them off, shown at once and put back if refused. */
export const useSetItemLeader = (
  serviceTypeId: string | null,
  planId: string | null
) => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.planItems(serviceTypeId, planId);
  return useMutation<
    PlanItemLeader[],
    Error,
    SetLeaderInput,
    { snapshot: PlanItemsOptimisticSnapshot }
  >({
    mutationKey: queryKey,
    // The run sheet's own edits share this scope, so writes to one plan land in order.
    scope: {
      id: `plan-items:${JSON.stringify([serviceTypeId, planId])}`,
    },
    mutationFn: async ({ itemId, leader, leads }) => {
      if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
        throw new Error("A service type and plan must be selected.");
      }
      return await productClient.run((api) =>
        api.planItems.setLeader({
          params: { serviceTypeId, planId, itemId },
          payload: { leader, leads },
        })
      );
    },
    onMutate: async ({ itemId, leader, leads }) => {
      await queryClient.cancelQueries({ queryKey });
      return {
        snapshot: applyPlanItemsOptimisticUpdate(
          queryClient,
          queryKey,
          (current) =>
            changeItem(current, itemId, (item) =>
              withLeader(item, leader, leads)
            )
        ),
      };
    },
    onSuccess: (leaders, { itemId }) => {
      // Two ticked quickly: the first answer doesn't know of the second.
      if (queryClient.isMutating({ mutationKey: queryKey }) === 1) {
        changePlanItems(queryClient, queryKey, (current = []) =>
          changeItem(current, itemId, (item) => ({ ...item, leaders }))
        );
      }
    },
    onError: (error, _input, context) => {
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      toast.error(failureMessage(error, "Couldn’t save who leads."));
    },
    onSettled: (_leaders, error, _input, context) => {
      discardPlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      settlePlanItemsQuery(
        queryClient,
        queryKey,
        error === null
          ? LEADER_CHANGE
          : failedPlanItemsChange(error, LEADER_CHANGE)
      );
    },
  });
};
