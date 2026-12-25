import { failureMessage } from "@pcobooster/client/product-client";
import { keyEditOf } from "@pcobooster/planning-center-models/plan-item-edit";
import type { PlanItemEdit } from "@pcobooster/planning-center-models/plan-item-edit";
import {
  applyPlanItemDraft,
  replacePlanItem,
} from "@pcobooster/planning-center-models/plan-item-order";
import type {
  ArrangementOption,
  KeyOption,
  PlanItem,
} from "@pcobooster/planning-center-models/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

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
import type { PlanItemsOptimisticSnapshot } from "@/lib/plan-items-query-state";
import { queryKeys } from "@/lib/query-keys";
import { savePlanItemEdit } from "@/lib/save-plan-item-edit";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
import { productClient } from "@/product-client";

/** Changes to the songs of one set, made where the sets are listed. */
export const useEditSet = (serviceTypeId: string, planId: string) => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.planItems(serviceTypeId, planId);
  const scope = {
    id: `plan-items:${JSON.stringify([serviceTypeId, planId])}`,
  };
  // Hidden here rather than in the cache, so a refetch during the undo window can't show them.
  const [heldIds, setHeldIds] = useState<ReadonlySet<string>>(() => new Set());

  const { mutate: saveEdit } = useMutation<
    PlanItem,
    Error,
    PlanItemEdit,
    { snapshot: PlanItemsOptimisticSnapshot }
  >({
    mutationKey: queryKey,
    scope,
    mutationFn: async (edit) =>
      await savePlanItemEdit({ serviceTypeId, planId }, edit),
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
    onError: (error, { item }, context) => {
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      toast.error(
        failureMessage(error, `Couldn’t change the key of “${item.title}”.`)
      );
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

  const { mutateAsync: deleteItem } = useMutation({
    mutationKey: queryKey,
    scope,
    mutationFn: async ({ id }: PlanItem) =>
      await productClient.run((api) =>
        api.planItems.delete({ params: { itemId: id, serviceTypeId, planId } })
      ),
    onSuccess: async (_removed, { id }) => {
      await queryClient.cancelQueries({ queryKey });
      changePlanItems(queryClient, queryKey, (current) =>
        current?.filter((item) => item.id !== id)
      );
    },
    onSettled: (_removed, error, { song }) => {
      const change = {
        kind: "item",
        songIds: song === null ? [] : [song.id],
        filesChanged: true,
      } as const;
      settlePlanItemsQuery(
        queryClient,
        queryKey,
        error === null ? change : failedPlanItemsChange(error, change)
      );
    },
  });

  return {
    heldIds,
    changeKey: (
      item: PlanItem,
      arrangement: ArrangementOption,
      key: KeyOption
    ) => {
      if (item.key?.id !== key.id || item.arrangement?.id !== arrangement.id) {
        saveEdit(keyEditOf(item, arrangement, key));
      }
    },
    /** Takes the song off right away; the toast can bring it back. */
    remove: (item: PlanItem, dateLabel: string) => {
      const showAgain = () => {
        setHeldIds((current) => {
          const next = new Set(current);
          next.delete(item.id);
          return next;
        });
      };
      setHeldIds((current) => new Set([...current, item.id]));
      holdWithUndo(
        `plan-item:${item.id}`,
        `Removed “${item.title}” from ${dateLabel}`,
        async (undone) => {
          if (await undone) {
            showAgain();
            return;
          }
          try {
            await deleteItem(item);
          } catch (error) {
            const message = `Couldn’t remove “${item.title}”.`;
            toast.error(
              error instanceof Error ? failureMessage(error, message) : message
            );
            showAgain();
          }
        }
      );
    },
  };
};
