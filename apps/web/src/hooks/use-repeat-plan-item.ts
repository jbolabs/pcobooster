import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { insertPlanItem } from "@pcobooster/planning-center-models/plan-item-order";
import { rowsUnder } from "@pcobooster/planning-center-models/plan-sections";
import {
  repeatPlanItem,
  repeatPlanRows,
} from "@pcobooster/planning-center-models/repeat-plan-item";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import {
  mutationOptions,
  useMutation,
  useQueries,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import type { DatedPlan } from "@/hooks/use-plans-after";
import { inTurn } from "@/lib/in-turn";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import { planItemAgain } from "@/lib/new-song-item";
import { copyTeamNotes, deletePlanItem } from "@/lib/plan-item-writes";
import {
  changePlanItems,
  settlePlanItemsQuery,
} from "@/lib/plan-items-query-state";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** Long enough to read how many plans changed and take it back. */
const UNDO_MS = 8000;

/** What goes on the other plans: a header or item, or with `rowIds` the rows selected. */
export interface RepeatSource {
  readonly item: PlanItem;
  readonly rowIds?: readonly string[];
}

const repeatOn = (
  { item, rowIds }: RepeatSource,
  items: readonly PlanItem[],
  there: readonly PlanItem[]
) =>
  rowIds === undefined
    ? repeatPlanItem(item.id, items, there)
    : repeatPlanRows(rowIds, items, there);

/** Where they would go on each of the later plans. */
export const useRepeatedItems = (
  source: RepeatSource,
  planId: string,
  later: readonly DatedPlan[],
  serviceTypeId: string
) => {
  const [own, ...lists] = useQueries({
    queries: [planId, ...later.map(({ id }) => id)].map((id) =>
      createPlanItemsQueryOptions(serviceTypeId, id)
    ),
  });
  const items = own?.data;
  return {
    items: items ?? [],
    /** How many rows go along with the first. */
    along:
      source.rowIds === undefined
        ? rowsUnder(items ?? [], source.item.id).length
        : source.rowIds.length - 1,
    plans: later.map((plan, index) => {
      const there = lists[index]?.data;
      return {
        plan,
        repeated:
          items === undefined || there === undefined
            ? null
            : repeatOn(source, items, there),
      };
    }),
    loading: lists.some(isWaiting),
    failure: loadFailureOf(lists),
  };
};

/** Whether all of them were removed. */
const deletePlanItems = async (
  plan: { readonly serviceTypeId: string; readonly planId: string },
  items: readonly PlanItem[]
): Promise<boolean> => {
  let isComplete = true;
  for (const { id } of items) {
    // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- one write at a time stays inside Planning Center's rate limit
    isComplete = (await deletePlanItem(plan, id)) && isComplete;
  }
  return isComplete;
};

/**
 * Adds the rows to one plan with their team notes, in their place, or leaves nothing there.
 */
const addToPlan = async (
  queryClient: QueryClient,
  serviceTypeId: string,
  source: RepeatSource,
  items: readonly PlanItem[],
  planId: string
): Promise<readonly PlanItem[]> => {
  const params = { serviceTypeId, planId };
  // The move sends the whole order, and the page's may be old.
  const there = await productClient.run((api) =>
    api.planItems.list({ params })
  );
  const repeated = repeatOn(source, items, there);
  if (repeated.kind === "same") {
    throw new Error("The plan has it already.");
  }
  const added: PlanItem[] = [];
  let placed = there;
  try {
    for (const row of repeated.rows) {
      // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- saved in order, one write at a time
      const created = await productClient.run((api) =>
        api.planItems.create({ params, payload: planItemAgain(row) })
      );
      placed = insertPlanItem(placed, created, {
        afterItemId: added.at(-1)?.id ?? repeated.after?.id ?? null,
      });
      added.push(created);
      // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- one write at a time stays inside Planning Center's rate limit
      await copyTeamNotes(params, created.id, row);
    }
    if (placed.at(-1)?.id !== added.at(-1)?.id) {
      await productClient.run((api) =>
        api.planItems.reorder({
          params,
          payload: { sequence: placed.map(({ id }) => id) },
        })
      );
    }
  } catch (error) {
    await deletePlanItems(params, added);
    throw error;
  }
  changePlanItems(
    queryClient,
    queryKeys.planItems(serviceTypeId, planId),
    () => placed
  );
  return added;
};

const songIdsOf = (items: readonly PlanItem[]) =>
  items.flatMap(({ song }) => (song === null ? [] : [song.id]));

const nameOf = ({ item, rowIds = [] }: RepeatSource): string => {
  const name = `“${item.title || "Untitled item"}”`;
  return rowIds.length < 2 ? name : `${name} and ${rowIds.length - 1} more`;
};

const days = new Intl.ListFormat("en-US", { type: "conjunction" });

const repeatMutation = (
  queryClient: QueryClient,
  serviceTypeId: string,
  timeZone: string
) => {
  const daysOf = (plans: readonly DatedPlan[]) =>
    days.format(
      plans.map(({ sortDate }) =>
        formatCalendarDateLabel(sortDate, timeZone, "monthDay")
      )
    );
  const settle = (plans: readonly DatedPlan[], songIds: readonly string[]) => {
    for (const { id } of plans) {
      settlePlanItemsQuery(
        queryClient,
        queryKeys.planItems(serviceTypeId, id),
        { kind: "item", songIds, filesChanged: songIds.length > 0 }
      );
    }
  };
  const takeBack = async (
    added: readonly {
      readonly entry: DatedPlan;
      readonly result: readonly PlanItem[];
    }[]
  ) => {
    const { failed } = await inTurn(added, async ({ entry, result }) => {
      if (
        !(await deletePlanItems({ serviceTypeId, planId: entry.id }, result))
      ) {
        throw new Error("Couldn’t remove the item.");
      }
      const removed = new Set(result.map(({ id }) => id));
      changePlanItems(
        queryClient,
        queryKeys.planItems(serviceTypeId, entry.id),
        (current) => current?.filter(({ id }) => !removed.has(id))
      );
    });
    if (failed.length > 0) {
      toast.error(`Couldn’t undo ${daysOf(failed.map(({ entry }) => entry))}.`);
    }
    settle(
      added.map(({ entry }) => entry),
      [...new Set(added.flatMap(({ result }) => songIdsOf(result)))]
    );
  };
  return mutationOptions({
    mutationFn: async ({
      source,
      items,
      plans,
    }: {
      source: RepeatSource;
      /** The whole of its own plan, which says where it goes. */
      items: readonly PlanItem[];
      plans: readonly DatedPlan[];
    }) =>
      await inTurn(
        plans,
        async ({ id }) =>
          await addToPlan(queryClient, serviceTypeId, source, items, id)
      ),
    onSuccess: ({ done, failed }, { source }) => {
      const name = nameOf(source);
      if (done.length === 0) {
        toast.error(`Couldn’t add ${name} to ${daysOf(failed)}.`);
        return;
      }
      const isComplete = failed.length === 0;
      const { rowIds } = source;
      const isWhole =
        rowIds === undefined ||
        done.every(({ result }) => result.length === rowIds.length);
      const added = `Added ${isWhole ? name : "the missing rows"} to ${done.length} ${done.length === 1 ? "plan" : "plans"}`;
      const show = isComplete ? toast : toast.error;
      show(isComplete ? added : `${added}, but not to ${daysOf(failed)}`, {
        duration: UNDO_MS,
        action: {
          label: "Undo",
          onClick: () => {
            void takeBack(done);
          },
        },
      });
    },
    onSettled: (result, _error, { plans }) => {
      settle(plans, [
        ...new Set(
          (result?.done ?? []).flatMap((added) => songIdsOf(added.result))
        ),
      ]);
    },
  });
};

export const useRepeatPlanItem = (serviceTypeId: string) =>
  useMutation(
    repeatMutation(useQueryClient(), serviceTypeId, useOrganizationTimeZone())
  );
