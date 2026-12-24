import type { NoteCategory } from "@pcobooster/contracts/http/plan-items";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import { withNote } from "@pcobooster/planning-center-models/plan-item-cues";
import type {
  PlanItem,
  PlanItemNote,
} from "@pcobooster/planning-center-models/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { dismissFailedSave, showFailedSave } from "@/lib/failed-save-toast";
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

export interface SetNoteInput {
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

const noteField = (itemId: string, category: NoteCategory) =>
  `${itemId}:note:${category.id}`;

/** Saves one team's note on an item, shown at once and put back if Planning Center refuses it. */
export const useSetItemNote = (
  serviceTypeId: string | null,
  planId: string | null
) => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.planItems(serviceTypeId, planId);
  const mutation = useMutation<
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
    mutationFn: async ({ itemId, category, content }) => {
      if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
        throw new Error("A service type and plan must be selected.");
      }
      return await productClient.run((api) =>
        api.planItems.setNote({
          params: { serviceTypeId, planId, itemId, categoryId: category.id },
          payload: { content },
        })
      );
    },
    onMutate: async ({ itemId, category, content }) => {
      dismissFailedSave(noteField(itemId, category));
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
    onError: (error, input, context) => {
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      showFailedSave({
        field: noteField(input.itemId, input.category),
        name: `the ${input.category.name} note`,
        error,
        onRetry: () => {
          mutation.mutate(input);
        },
      });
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
  return mutation;
};
