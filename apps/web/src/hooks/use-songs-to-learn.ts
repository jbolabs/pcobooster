import {
  nextPlans,
  songsToLearn,
} from "@pcobooster/planning-center-models/songs-to-learn";
import type { ScheduledPlan } from "@pcobooster/planning-center-models/songs-to-learn";
import { useQueries, useQueryClient } from "@tanstack/react-query";

import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import { savedPlanItems } from "@/lib/plan-cache";
import { hydrateQueryFromCache } from "@/lib/query-cache-hydration";

/** The songs on the person's next few plans, once every plan has answered. */
export const useSongsToLearn = (
  entries: readonly ScheduledPlan[],
  orgTimeZone: string
) => {
  const queryClient = useQueryClient();
  const plans = nextPlans(entries);
  const reads = useQueries({
    queries: plans.map(({ serviceTypeId, planId }) => {
      const options = createPlanItemsQueryOptions(serviceTypeId, planId);
      hydrateQueryFromCache(queryClient, options.queryKey, () =>
        savedPlanItems.read(serviceTypeId, planId)
      );
      return options;
    }),
  });
  const loading = reads.some(isWaiting);
  return {
    loading,
    failure: loadFailureOf(reads),
    // A song belongs under its first day, so a list missing a plan would move rows as it loads.
    days: loading
      ? []
      : songsToLearn(
          plans.map(({ sortDate }, index) => ({
            sortDate,
            items: reads[index]?.data ?? [],
          })),
          orgTimeZone
        ),
  };
};
