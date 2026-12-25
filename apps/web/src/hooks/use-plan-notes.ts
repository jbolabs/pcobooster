import { callForQuery } from "@pcobooster/client/query";
import type { PlanNoteCategory } from "@pcobooster/contracts/http/catalog";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { savedPlanNotes } from "@/lib/plan-cache";
import { useHydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import { refreshOnReturn } from "@/lib/refresh-on-return";
import { productClient } from "@/product-client";

const PLAN_NOTES_STALE_TIME_MS = 60 * 1000;

/** What leaders wrote on the plan itself, such as where to park. */
export const usePlanNotes = (serviceTypeId: string, planId: string) => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.planNotes(serviceTypeId, planId);
  useHydrateQueryFromCache(queryKey, () =>
    savedPlanNotes.read(serviceTypeId, planId)
  );
  return useQuery<PlanNoteCategory[]>({
    queryKey,
    queryFn: async (context) => {
      const notes = await callForQuery(context, productClient, (api) =>
        api.catalog.planNotes({ params: { serviceTypeId, planId } })
      );
      savedPlanNotes.write(serviceTypeId, planId, notes);
      return notes;
    },
    staleTime: PLAN_NOTES_STALE_TIME_MS,
    refetchOnWindowFocus: refreshOnReturn(queryClient),
  });
};
