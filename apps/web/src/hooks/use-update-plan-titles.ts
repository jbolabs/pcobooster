import type { PlanTitles } from "@pcobooster/contracts/http/catalog";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  planTitlesOf,
  replacedTitles,
} from "@pcobooster/planning-center-models/plan-titles";
import type { PlanTitlesEdit } from "@pcobooster/planning-center-models/plan-titles";
import type { Plan } from "@pcobooster/planning-center-models/types";
import {
  mutationOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { DatedPlan } from "@/hooks/use-plans-after";
import { dismissFailedSave, showFailedSave } from "@/lib/failed-save-toast";
import { inTurn } from "@/lib/in-turn";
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

const readTitlesAgain = (
  queryClient: QueryClient,
  serviceTypeId: string,
  planIds: readonly string[]
) => {
  for (const planId of planIds) {
    savedPlanDetails.clear(`${serviceTypeId}:${planId}`);
  }
  for (const queryKey of [
    queryKeys.plans(serviceTypeId),
    ...planIds.map((planId) => queryKeys.planDetails(serviceTypeId, planId)),
    queryKeys.myScheduledPlans(),
    ["adjacent-plans", serviceTypeId],
    ["past-plans"],
  ]) {
    void queryClient.invalidateQueries({ queryKey });
  }
};

const saveTitles = async (
  serviceTypeId: string,
  planId: string,
  edit: PlanTitlesEdit
) =>
  await productClient.run((api) =>
    api.catalog.updatePlan({ params: { serviceTypeId, planId }, payload: edit })
  );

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
    mutationFn: async (edit) => await saveTitles(serviceTypeId, planId, edit),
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
      readTitlesAgain(queryClient, serviceTypeId, [planId]);
    },
  });
  return mutation;
};

/** Long enough to read how many plans changed and take it back. */
const UNDO_MS = 8000;

const days = new Intl.ListFormat("en-US", { type: "conjunction" });

const seriesMutation = (
  queryClient: QueryClient,
  serviceTypeId: string,
  timeZone: string
) => {
  /** Gives each plan the series it is asked to have, one plan at a time. */
  const save = async (
    plans: readonly DatedPlan[],
    seriesOf: (plan: DatedPlan) => string
  ) => {
    await queryClient.cancelQueries({
      queryKey: queryKeys.plans(serviceTypeId),
    });
    const answer = await inTurn(plans, async (plan) => {
      const edit = { seriesTitle: seriesOf(plan) };
      await saveTitles(serviceTypeId, plan.id, edit);
      showTitles(queryClient, serviceTypeId, plan.id, edit);
    });
    readTitlesAgain(
      queryClient,
      serviceTypeId,
      plans.map(({ id }) => id)
    );
    return answer;
  };
  const daysOf = (plans: readonly DatedPlan[]) =>
    days.format(
      plans.map(({ sortDate }) =>
        formatCalendarDateLabel(sortDate, timeZone, "monthDay")
      )
    );
  const takeBack = async (plans: readonly DatedPlan[]) => {
    const { failed } = await save(
      plans,
      (plan) => planTitlesOf(plan).seriesTitle
    );
    if (failed.length > 0) {
      toast.error(`Couldn’t undo ${daysOf(failed)}.`);
    }
  };
  return mutationOptions({
    mutationFn: async ({
      seriesTitle,
      plans,
    }: {
      seriesTitle: string;
      /** As they are now, for Undo. */
      plans: readonly DatedPlan[];
    }) => await save(plans, () => seriesTitle),
    onSuccess: ({ done, failed }, { seriesTitle }) => {
      if (done.length === 0) {
        toast.error(`Couldn’t save the series to ${daysOf(failed)}.`);
        return;
      }
      const isComplete = failed.length === 0;
      const saved = `“${seriesTitle}” added to ${done.length} more ${done.length === 1 ? "plan" : "plans"}`;
      const show = isComplete ? toast : toast.error;
      show(isComplete ? saved : `${saved}, but not to ${daysOf(failed)}`, {
        duration: UNDO_MS,
        action: {
          label: "Undo",
          onClick: () => {
            void takeBack(done.map(({ entry }) => entry));
          },
        },
      });
    },
  });
};

/** Puts one series on several plans. */
export const useSeriesOnPlans = (serviceTypeId: string) =>
  useMutation(
    seriesMutation(useQueryClient(), serviceTypeId, useOrganizationTimeZone())
  );
