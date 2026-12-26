import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { clampPlanItemLength } from "@pcobooster/planning-center-models/plan-item-draft";
import { insertPlanItem } from "@pcobooster/planning-center-models/plan-item-order";
import { repeatPlanItem } from "@pcobooster/planning-center-models/repeat-plan-item";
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
import { copyTeamNotes, deletePlanItem } from "@/lib/plan-item-writes";
import {
  changePlanItems,
  settlePlanItemsQuery,
} from "@/lib/plan-items-query-state";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** Long enough to read how many plans changed and take it back. */
const UNDO_MS = 8000;

/** Where the item would go on each of the later plans. */
export const useRepeatedItems = (
  item: PlanItem,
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
    plans: later.map((plan, index) => {
      const there = lists[index]?.data;
      return {
        plan,
        repeated:
          items === undefined || there === undefined
            ? null
            : repeatPlanItem(item.id, items, there),
      };
    }),
    loading: lists.some(isWaiting),
    failure: loadFailureOf(lists),
  };
};

/** Adds the item to one plan with its team notes, in its place, or leaves nothing there. */
const addToPlan = async (
  queryClient: QueryClient,
  serviceTypeId: string,
  item: PlanItem,
  items: readonly PlanItem[],
  planId: string
): Promise<PlanItem> => {
  const params = { serviceTypeId, planId };
  // The move sends the whole order, and the page's may be old.
  const there = await productClient.run((api) =>
    api.planItems.list({ params })
  );
  const repeated = repeatPlanItem(item.id, items, there);
  if (repeated.kind === "same") {
    throw new Error("The plan has it already.");
  }
  const created = await productClient.run((api) =>
    api.planItems.create({
      params,
      payload: {
        title: item.title,
        itemType: item.itemType === "header" ? "header" : "item",
        servicePosition: item.servicePosition,
        description: item.description,
        htmlDetails: item.htmlDetails,
        length:
          item.length === null ? undefined : clampPlanItemLength(item.length),
      },
    })
  );
  const placed = insertPlanItem(there, created, {
    afterItemId: repeated.after?.id ?? null,
  });
  try {
    await copyTeamNotes(params, created.id, item);
    if (placed.at(-1)?.id !== created.id) {
      await productClient.run((api) =>
        api.planItems.reorder({
          params,
          payload: { sequence: placed.map(({ id }) => id) },
        })
      );
    }
  } catch (error) {
    await deletePlanItem(params, created.id);
    throw error;
  }
  changePlanItems(
    queryClient,
    queryKeys.planItems(serviceTypeId, planId),
    () => placed
  );
  return created;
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
  const settle = (plans: readonly DatedPlan[]) => {
    for (const { id } of plans) {
      settlePlanItemsQuery(
        queryClient,
        queryKeys.planItems(serviceTypeId, id),
        { kind: "item", songIds: [], filesChanged: false }
      );
    }
  };
  const takeBack = async (
    added: readonly { readonly entry: DatedPlan; readonly result: PlanItem }[]
  ) => {
    const { failed } = await inTurn(added, async ({ entry, result }) => {
      if (
        !(await deletePlanItem({ serviceTypeId, planId: entry.id }, result.id))
      ) {
        throw new Error("Couldn’t remove the item.");
      }
      changePlanItems(
        queryClient,
        queryKeys.planItems(serviceTypeId, entry.id),
        (current) => current?.filter(({ id }) => id !== result.id)
      );
    });
    if (failed.length > 0) {
      toast.error(`Couldn’t undo ${daysOf(failed.map(({ entry }) => entry))}.`);
    }
    settle(added.map(({ entry }) => entry));
  };
  return mutationOptions({
    mutationFn: async ({
      item,
      items,
      plans,
    }: {
      item: PlanItem;
      /** The whole of its own plan, which says where it goes. */
      items: readonly PlanItem[];
      plans: readonly DatedPlan[];
    }) =>
      await inTurn(
        plans,
        async ({ id }) =>
          await addToPlan(queryClient, serviceTypeId, item, items, id)
      ),
    onSuccess: ({ done, failed }, { item }) => {
      const name = `“${item.title || "Untitled item"}”`;
      if (done.length === 0) {
        toast.error(`Couldn’t add ${name} to ${daysOf(failed)}.`);
        return;
      }
      const isComplete = failed.length === 0;
      const added = `Added ${name} to ${done.length} ${done.length === 1 ? "plan" : "plans"}`;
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
    onSettled: (_result, _error, { plans }) => {
      settle(plans);
    },
  });
};

export const useRepeatPlanItem = (serviceTypeId: string) =>
  useMutation(
    repeatMutation(useQueryClient(), serviceTypeId, useOrganizationTimeZone())
  );
