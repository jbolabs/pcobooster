import { removedSongs } from "@pcobooster/planning-center-models/seen-songs";
import {
  itemsToLearn,
  mayHoldOtherServices,
  nextPlans,
  songsToLearn,
} from "@pcobooster/planning-center-models/songs-to-learn";
import type { ScheduledPlan } from "@pcobooster/planning-center-models/songs-to-learn";
import { useQueries, useQueryClient } from "@tanstack/react-query";

import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import { useCompareSongs } from "@/hooks/use-seen-songs";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import { savedPlanItems } from "@/lib/plan-cache";
import { hydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { refreshOnReturn } from "@/lib/refresh-on-return";

/** The songs on the person's next few plans, once every plan has answered. */
export const useSongsToLearn = (
  entries: readonly ScheduledPlan[],
  orgTimeZone: string
) => {
  const queryClient = useQueryClient();
  const compareSongs = useCompareSongs();
  const plans = nextPlans(entries);
  const reads = useQueries({
    queries: plans.map(({ serviceTypeId, planId }) => {
      const options = createPlanItemsQueryOptions(serviceTypeId, planId);
      hydrateQueryFromCache(queryClient, options.queryKey, () =>
        savedPlanItems.read(serviceTypeId, planId)
      );
      return {
        ...options,
        refetchOnWindowFocus: refreshOnReturn(queryClient),
      };
    }),
  });
  const times = useQueries({
    queries: plans.map((plan, index) => ({
      ...createPlanTimesQueryOptions(plan.serviceTypeId, plan.planId),
      enabled: mayHoldOtherServices(plan, reads[index]?.data ?? []),
    })),
  });
  // Without a plan's times, all its songs are listed.
  const loading =
    reads.some(isWaiting) || times.some(({ isLoading }) => isLoading);
  const toLearn = plans.map((plan, index) => {
    const allItems = reads[index]?.data ?? null;
    const seen = allItems === null ? {} : compareSongs(plan.planId, allItems);
    return {
      planId: plan.planId,
      sortDate: plan.sortDate,
      /** The whole plan, null until it is read; `items` are the ones this person needs. */
      allItems,
      items: itemsToLearn(plan, allItems ?? [], times[index]?.data ?? []),
      seen,
      // A song gone from a plan with several services may never have been theirs to learn.
      removed: mayHoldOtherServices(plan, allItems ?? [])
        ? []
        : removedSongs(seen),
    };
  });
  return {
    loading,
    failure: loadFailureOf(reads),
    plans: toLearn,
    // A song belongs under its first day, so a list missing a plan would move rows as it loads.
    days: loading ? [] : songsToLearn(toLearn, orgTimeZone),
  };
};
