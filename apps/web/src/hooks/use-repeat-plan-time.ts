import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { repeatPlanTime } from "@pcobooster/planning-center-models/repeat-plan-time";
import type { RepeatedTime } from "@pcobooster/planning-center-models/repeat-plan-time";
import type { Plan, PlanTime } from "@pcobooster/planning-center-models/types";
import {
  mutationOptions,
  useMutation,
  useQueries,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import { usePlans } from "@/hooks/use-plans";
import { invalidateCandidateHistoryQueries } from "@/hooks/use-schedule-cache-optimism";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import {
  savedPlanDetails,
  savedPlanTimes,
  savedTeamPositions,
} from "@/lib/plan-cache";
import { queryKeys } from "@/lib/query-keys";
import { rememberOwnTime, rememberOwnTimeRemoval } from "@/lib/seen-times";
import { productClient } from "@/product-client";

/** About a quarter; each costs a read when the list opens. */
const PLANS_OFFERED = 12;
/** Long enough to read how many plans changed and take it back. */
const UNDO_MS = 8000;

export interface DatedPlan extends Plan {
  readonly sortDate: Date;
}

const isDated = (plan: Plan): plan is DatedPlan => plan.sortDate !== undefined;

/** The open plan with its date, and the coming ones after it. */
export const usePlansAfter = (
  serviceTypeId: string | null,
  planId: string | null
) => {
  const plans = (usePlans(serviceTypeId).data ?? [])
    .filter(isDated)
    .toSorted((a, b) => a.sortDate.getTime() - b.sortDate.getTime());
  const index = plans.findIndex(({ id }) => id === planId);
  return {
    plan: plans[index] ?? null,
    later:
      index === -1 ? [] : plans.slice(index + 1, index + 1 + PLANS_OFFERED),
  };
};

/** What the time would do on each of the later plans. */
export const useRepeatedTimes = (
  source: PlanTime,
  plan: DatedPlan,
  times: readonly PlanTime[],
  later: readonly DatedPlan[],
  serviceTypeId: string
) => {
  const timeZone = useOrganizationTimeZone();
  const lists = useQueries({
    queries: later.map(({ id }) =>
      createPlanTimesQueryOptions(serviceTypeId, id)
    ),
  });
  return {
    plans: later.map((to, index) => {
      const data = lists[index]?.data;
      return {
        plan: to,
        repeated:
          data === undefined
            ? null
            : repeatPlanTime(
                source,
                { sortDate: plan.sortDate, times },
                { sortDate: to.sortDate, times: data },
                timeZone
              ),
      };
    }),
    loading: lists.some(isWaiting),
    failure: loadFailureOf(lists),
  };
};

export interface TimeToRepeat {
  readonly plan: DatedPlan;
  readonly repeated: Extract<RepeatedTime, { kind: "add" | "change" }>;
}

interface SavedTime extends TimeToRepeat {
  readonly saved: PlanTime;
}

/** Reads again whatever shows these plans' times or goes by them. */
const settlePlans = async (
  queryClient: QueryClient,
  serviceTypeId: string,
  planIds: readonly string[]
) => {
  savedPlanTimes.clear();
  savedPlanDetails.clear();
  savedTeamPositions.clear();
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.plans(serviceTypeId) }),
    ...planIds.flatMap((planId) => [
      queryClient.invalidateQueries({
        queryKey: queryKeys.planTimes(serviceTypeId, planId),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.teamPositions(serviceTypeId, planId, null),
      }),
    ]),
    invalidateCandidateHistoryQueries(queryClient),
  ]);
};

/** Changes only the hours of a time a plan has: who it is for stays that plan’s own. */
const saveOne = async (
  serviceTypeId: string,
  source: PlanTime,
  { plan, repeated }: TimeToRepeat
): Promise<PlanTime> => {
  const params = { serviceTypeId, planId: plan.id };
  const hours = {
    startsAt: repeated.startsAt.toISOString(),
    endsAt: repeated.endsAt?.toISOString() ?? null,
  };
  const saved = await productClient.run((api) =>
    repeated.kind === "change"
      ? api.planTimes.update({
          params: { ...params, planTimeId: repeated.time.id },
          payload: hours,
        })
      : api.planTimes.create({
          params,
          payload: {
            ...hours,
            name: source.name,
            timeType: source.timeType,
            assignedTeamIds: source.assignedTeamIds,
            assignedPositionIds: source.assignedPositionIds,
          },
        })
  );
  rememberOwnTime(plan.id, saved);
  return saved;
};

const takeBackOne = async (
  serviceTypeId: string,
  { plan, repeated, saved }: SavedTime
) => {
  const params = {
    serviceTypeId,
    planId: plan.id,
    planTimeId: saved.id,
  };
  if (repeated.kind === "add") {
    rememberOwnTimeRemoval(plan.id, saved.id);
    await productClient.run((api) => api.planTimes.delete({ params }));
    return;
  }
  const { startsAt, endsAt } = repeated.time;
  rememberOwnTime(
    plan.id,
    await productClient.run((api) =>
      api.planTimes.update({
        params,
        payload: {
          startsAt: startsAt.toISOString(),
          endsAt: endsAt?.toISOString() ?? null,
        },
      })
    )
  );
};

/** Does each in turn, which stays inside Planning Center's rate limit, and answers which failed. */
const inTurn = async <Entry extends TimeToRepeat, Done>(
  entries: readonly Entry[],
  run: (entry: Entry) => Promise<Done>
) => {
  const done: { readonly entry: Entry; readonly result: Done }[] = [];
  const failed: Entry[] = [];
  for (const entry of entries) {
    try {
      // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- one write at a time stays inside Planning Center's rate limit
      done.push({ entry, result: await run(entry) });
    } catch {
      failed.push(entry);
    }
  }
  return { done, failed };
};

const days = new Intl.ListFormat("en-US", { type: "conjunction" });

const repeatMutation = (
  queryClient: QueryClient,
  serviceTypeId: string,
  timeZone: string
) => {
  const daysOf = (entries: readonly TimeToRepeat[]) =>
    days.format(
      entries.map(({ plan }) =>
        formatCalendarDateLabel(plan.sortDate, timeZone, "monthDay")
      )
    );
  const takeBack = async (saved: readonly SavedTime[]) => {
    const { failed } = await inTurn(saved, async (entry) => {
      await takeBackOne(serviceTypeId, entry);
    });
    if (failed.length > 0) {
      toast.error(`Couldn’t undo ${daysOf(failed)}.`);
    }
    await settlePlans(
      queryClient,
      serviceTypeId,
      saved.map(({ plan }) => plan.id)
    );
  };
  return mutationOptions({
    mutationFn: async ({
      source,
      entries,
    }: {
      source: PlanTime;
      entries: readonly TimeToRepeat[];
    }) =>
      await inTurn(
        entries,
        async (entry) => await saveOne(serviceTypeId, source, entry)
      ),
    onSuccess: ({ done, failed }) => {
      if (done.length === 0) {
        toast.error(`Couldn’t save to ${daysOf(failed)}.`);
        return;
      }
      // One message, so a plan that refused it doesn't cover the Undo for the rest.
      const saved = done.length === 1 ? "1 plan" : `${done.length} plans`;
      const show = failed.length === 0 ? toast : toast.error;
      show(
        failed.length === 0
          ? `Saved to ${saved}`
          : `Saved to ${saved}, but not to ${daysOf(failed)}`,
        {
          duration: UNDO_MS,
          action: {
            label: "Undo",
            onClick: () => {
              void takeBack(
                done.map(({ entry, result }) => ({ ...entry, saved: result }))
              );
            },
          },
        }
      );
    },
    onSettled: async (_result, _error, { entries }) => {
      await settlePlans(
        queryClient,
        serviceTypeId,
        entries.map(({ plan }) => plan.id)
      );
    },
  });
};

export const useRepeatPlanTime = (serviceTypeId: string) =>
  useMutation(
    repeatMutation(useQueryClient(), serviceTypeId, useOrganizationTimeZone())
  );
