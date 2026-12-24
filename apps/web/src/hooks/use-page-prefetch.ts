import { speculativeQuery } from "@pcobooster/client/query";
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { linkOptions, useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { createChordChartSongQueryOptions } from "@/hooks/use-chord-chart-song";
import { useIntentPrefetch } from "@/hooks/use-intent-prefetch";
import { createPeopleDashboardPersonQueryOptions } from "@/hooks/use-people-dashboard-person";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { isQueryFresh } from "@/lib/intent-prefetch";
import { pageKey } from "@/lib/page-target";
import type { PageTarget, PlanTarget } from "@/lib/page-target";
import { planWorkspaceLink } from "@/lib/schedule-navigation";

/** The positions, items, and times every plan view is built from. */
export const createPlanOverviewQueryOptions = (plan: PlanTarget) => ({
  teamPositions: createTeamPositionsQueryOptions(
    plan.serviceTypeId,
    plan.planId,
    plan.seriesId
  ),
  planItems: createPlanItemsQueryOptions(plan.serviceTypeId, plan.planId),
  planTimes: createPlanTimesQueryOptions(plan.serviceTypeId, plan.planId),
});

/** What a page shows first; the rest of it loads once it is open. */
const pageQueryOptions = (target: PageTarget) => {
  if (target.page === "plan") {
    return Object.values(createPlanOverviewQueryOptions(target));
  }
  return target.page === "song"
    ? [createChordChartSongQueryOptions(target.songId)]
    : [createPeopleDashboardPersonQueryOptions(target.personId, null)];
};

const loadPage = async (
  queryClient: QueryClient,
  target: PageTarget
): Promise<void> => {
  if (target.page === "plan") {
    const { teamPositions, planItems, planTimes } =
      createPlanOverviewQueryOptions(target);
    await Promise.allSettled([
      queryClient.query(speculativeQuery(teamPositions)),
      queryClient.query(speculativeQuery(planItems)),
      queryClient.query(speculativeQuery(planTimes)),
    ]);
    return;
  }
  await (target.page === "song"
    ? queryClient.query(
        speculativeQuery(createChordChartSongQueryOptions(target.songId))
      )
    : queryClient.query(
        speculativeQuery(
          createPeopleDashboardPersonQueryOptions(target.personId, null)
        )
      ));
};

const pageLink = (target: PageTarget) => {
  if (target.page === "plan") {
    return planWorkspaceLink(target.serviceTypeId, target.planId);
  }
  return target.page === "song"
    ? linkOptions({
        to: "/songs/$songId",
        params: { songId: target.songId },
      })
    : linkOptions({
        to: "/people/$personId",
        params: { personId: target.personId },
      });
};

/** Loads a page's code and first data once someone rests on the way to it. */
export const usePagePrefetch = () => {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useIntentPrefetch<PageTarget>({
    keyOf: pageKey,
    isFresh: (target) =>
      pageQueryOptions(target).every(({ queryKey, staleTime }) =>
        isQueryFresh(queryClient, queryKey, staleTime)
      ),
    prefetch: async (target) => {
      void router.preloadRoute(pageLink(target));
      await loadPage(queryClient, target);
    },
  });
};

/** Loads the page a keyboard selection rests on, as resting a pointer on its link would. */
export const usePrefetchPage = (target: PageTarget | null) => {
  const { getIntentProps } = usePagePrefetch();
  const targetRef = useRef(target);
  useEffect(() => {
    targetRef.current = target;
  });
  const key = target === null ? null : pageKey(target);
  useEffect(() => {
    const intent =
      key === null || targetRef.current === null
        ? null
        : getIntentProps(targetRef.current);
    intent?.onFocus();
    return intent?.onBlur;
  }, [getIntentProps, key]);
};
