import { failureMessage } from "@pcobooster/client/product-client";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import {
  insertPlanItem,
  replacePlanItemById,
} from "@pcobooster/planning-center-models/plan-item-order";
import type {
  PlanItem,
  PlanItemLeader,
} from "@pcobooster/planning-center-models/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { planItemAgain } from "@/lib/new-song-item";
import { copyTeamNotes, deletePlanItem } from "@/lib/plan-item-writes";
import {
  applyPlanItemsOptimisticUpdate,
  changePlanItems,
  discardPlanItemsSnapshot,
  failedPlanItemsChange,
  restorePlanItemsSnapshot,
  settlePlanItemsQuery,
} from "@/lib/plan-items-query-state";
import type { PlanItemsOptimisticSnapshot } from "@/lib/plan-items-query-state";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

export interface CopiedRow {
  readonly item: PlanItem;
  readonly optimisticItemId: string;
}

interface DuplicateRows {
  readonly rows: readonly CopiedRow[];
  readonly afterItemId: string;
}

const saveCopy = async (
  params: { serviceTypeId: string; planId: string },
  item: PlanItem
): Promise<PlanItem> => {
  const created = await productClient.run((api) =>
    api.planItems.create({ params, payload: planItemAgain(item) })
  );
  try {
    await copyTeamNotes(params, created.id, item);
  } catch (error) {
    await deletePlanItem(params, created.id);
    throw error;
  }
  const leaders: PlanItemLeader[] = [];
  for (const leader of item.leaders ?? []) {
    try {
      // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- one write at a time stays inside Planning Center's rate limit
      await productClient.run((api) =>
        api.planItems.setLeader({
          params: { ...params, itemId: created.id },
          payload: { leader, leads: true },
        })
      );
      leaders.push(leader);
    } catch {
      // Someone since taken off the plan can't always be chosen again. The copy is still wanted.
    }
  }
  return { ...created, notes: item.notes, leaders };
};

const names = new Intl.ListFormat("en-US", { type: "conjunction" });

/** Says which copies are missing someone who leads the row they are of. */
const reportMissingLeaders = (
  saved: readonly PlanItem[],
  rows: readonly CopiedRow[]
) => {
  const missing = saved.flatMap(({ title, leaders = [] }, index) =>
    leaders.length < (rows[index]?.item.leaders ?? []).length
      ? [`“${title}”`]
      : []
  );
  if (missing.length > 0) {
    toast.error(`Couldn’t copy who leads ${names.format(missing)}.`);
  }
};

/**
 * Puts copies of a plan's rows in one place on it, as they are: details, team notes and who leads.
 * They show at once, and all are taken off again if any can't be saved.
 */
export const useDuplicatePlanRows = (
  serviceTypeId: string | null,
  planId: string | null,
  onSaved: (saved: readonly PlanItem[], rows: readonly CopiedRow[]) => void
) => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.planItems(serviceTypeId, planId);
  return useMutation<
    readonly PlanItem[],
    Error,
    DuplicateRows,
    { snapshot: PlanItemsOptimisticSnapshot }
  >({
    mutationKey: queryKey,
    // The run sheet's own edits share this scope, so writes to one plan land in order.
    scope: { id: `plan-items:${JSON.stringify([serviceTypeId, planId])}` },
    onMutate: async ({ rows, afterItemId }) => {
      await queryClient.cancelQueries({ queryKey });
      return {
        snapshot: applyPlanItemsOptimisticUpdate(
          queryClient,
          queryKey,
          (current) => {
            let next = current;
            let after = afterItemId;
            for (const { item, optimisticItemId } of rows) {
              next = insertPlanItem(
                next,
                { ...item, id: optimisticItemId, liveLengths: [] },
                { afterItemId: after }
              );
              after = optimisticItemId;
            }
            return next;
          }
        ),
      };
    },
    mutationFn: async ({ rows, afterItemId }) => {
      if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
        throw new Error("A service type and plan must be selected.");
      }
      const params = { serviceTypeId, planId };
      const saved: PlanItem[] = [];
      try {
        for (const { item } of rows) {
          // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- saved in order, one write at a time
          saved.push(await saveCopy(params, item));
        }
        // Planning Center adds them at the end. The move sends the whole order, so read it now.
        const there = await productClient.run((api) =>
          api.planItems.list({ params })
        );
        const copies = new Set(saved.map(({ id }) => id));
        const others = there.flatMap(({ id }) => (copies.has(id) ? [] : [id]));
        const at = others.indexOf(afterItemId);
        const sequence = others.toSpliced(
          at === -1 ? others.length : at + 1,
          0,
          ...copies
        );
        await productClient.run((api) =>
          api.planItems.reorder({ params, payload: { sequence } })
        );
      } catch (error) {
        for (const { id } of saved) {
          // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- one write at a time stays inside Planning Center's rate limit
          await deletePlanItem(params, id);
        }
        throw error;
      }
      return saved;
    },
    onSuccess: async (saved, { rows }) => {
      await queryClient.cancelQueries({ queryKey });
      changePlanItems(queryClient, queryKey, (current = []) => {
        let next = current;
        for (const [index, item] of saved.entries()) {
          const shown = next.find(
            ({ id }) => id === rows[index]?.optimisticItemId
          );
          if (shown !== undefined) {
            next = replacePlanItemById(next, shown.id, {
              ...item,
              sequence: shown.sequence,
            });
          }
        }
        return next;
      });
      onSaved(saved, rows);
      reportMissingLeaders(saved, rows);
    },
    onError: (error, { rows }, context) => {
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      toast.error(
        failureMessage(
          error,
          `Couldn’t duplicate “${rows[0]?.item.title ?? "that"}”.`
        )
      );
    },
    onSettled: (_saved, error, { rows }, context) => {
      discardPlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      const change = {
        kind: "item",
        songIds: rows.flatMap(({ item }) =>
          item.song === null ? [] : [item.song.id]
        ),
        filesChanged: true,
      } as const;
      settlePlanItemsQuery(
        queryClient,
        queryKey,
        error === null ? change : failedPlanItemsChange(error, change)
      );
    },
  });
};
