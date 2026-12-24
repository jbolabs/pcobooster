import { callForQuery } from "@pcobooster/client/query";
import type { NoteCategory } from "@pcobooster/contracts/http/plan-items";
import { withNote } from "@pcobooster/planning-center-models/plan-item-cues";
import type {
  PlanItem,
  PlanItemNote,
} from "@pcobooster/planning-center-models/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  applyPlanItemsOptimisticUpdate,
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

/** Churches rarely change their note categories. */
const CATEGORIES_STALE_TIME_MS = 60 * 60 * 1000;

/** The categories a service type's item notes go under, in the church's order. */
export const useNoteCategories = (serviceTypeId: string) =>
  useQuery({
    queryKey: queryKeys.noteCategories(serviceTypeId),
    queryFn: async (context) =>
      await callForQuery(context, productClient, (api) =>
        api.planItems.noteCategories({ params: { serviceTypeId } })
      ),
    staleTime: CATEGORIES_STALE_TIME_MS,
  });

interface SetNoteInput {
  readonly itemId: string;
  readonly category: NoteCategory;
  readonly content: string;
}

const NOTE_CHANGE: PlanItemsChange = {
  kind: "item",
  songIds: [],
  filesChanged: false,
};

const setNoteOn = (
  items: readonly PlanItem[],
  itemId: string,
  note: PlanItemNote
): PlanItem[] =>
  items.map((item) => (item.id === itemId ? withNote(item, note) : item));

/** Saves one team's note on an item, shown at once and put back if Planning Center refuses it. */
export const useSetItemNote = (serviceTypeId: string, planId: string) => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.planItems(serviceTypeId, planId);
  return useMutation<
    PlanItemNote | null,
    Error,
    SetNoteInput,
    { snapshot: PlanItemsOptimisticSnapshot }
  >({
    mutationKey: queryKey,
    // The run sheet's own edits share this scope, so writes to one plan land in order.
    scope: {
      id: `plan-items:${JSON.stringify([serviceTypeId, planId])}`,
    },
    mutationFn: async ({ itemId, category, content }) =>
      await productClient.run((api) =>
        api.planItems.setNote({
          params: { serviceTypeId, planId, itemId, categoryId: category.id },
          payload: { content },
        })
      ),
    onMutate: async ({ itemId, category, content }) => {
      await queryClient.cancelQueries({ queryKey });
      return {
        snapshot: applyPlanItemsOptimisticUpdate(
          queryClient,
          queryKey,
          (current) =>
            setNoteOn(current, itemId, {
              id: `optimistic-${category.id}`,
              category: category.name,
              content,
            })
        ),
      };
    },
    onError: (_error, { category }, context) => {
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      toast.error(`Couldn't save the ${category.name} note. Try again.`);
    },
    onSettled: (_note, error, _input, context) => {
      discardPlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      settlePlanItemsQuery(
        queryClient,
        queryKey,
        error === null ? NOTE_CHANGE : failedPlanItemsChange(error, NOTE_CHANGE)
      );
    },
  });
};
