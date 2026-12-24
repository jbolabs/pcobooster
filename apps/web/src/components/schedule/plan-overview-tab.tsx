import type { Plan } from "@pcobooster/contracts/http/catalog";
import {
  buildReadinessChecks,
  summarizeOrder,
  summarizeStaffing,
  summarizeTimes,
} from "@pcobooster/planning-center-models/plan-overview";
import type { SlotRef } from "@pcobooster/planning-center-models/scheduling-notifications";
import type {
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useState } from "react";

import { QueryDataBoundary } from "@/components/query-data-boundary";
import type { ReadQueryState } from "@/components/query-data-boundary";
import { PlanFilesBrowser } from "@/components/schedule/plan-files-browser";
import {
  OverviewLayout,
  PeopleCard,
  ReadinessCard,
  SongsCard,
  TimesCard,
} from "@/components/schedule/plan-overview-cards";
import type { PlanRef } from "@/components/schedule/plan-overview-cards";
import { overviewColumns } from "@/components/schedule/plan-overview-columns";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { usePlanItems } from "@/hooks/use-plan-items";
import { queryKeys } from "@/lib/query-keys";

/**
 * Planning Center's public API cannot send scheduling emails, so the notifications check hands
 * off to the plan there and rereads the roster when the scheduler comes back to this tab.
 */
const useRecheckRosterOnReturn = (
  plan: PlanRef & { seriesId: string | null }
) => {
  const queryClient = useQueryClient();
  const [armed, setArmed] = useState(false);
  const onReturn = useEffectEvent(() => {
    if (armed && document.visibilityState === "visible") {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.teamPositions(
          plan.serviceTypeId,
          plan.planId,
          plan.seriesId
        ),
        exact: true,
      });
    }
  });
  useEffect(() => {
    const handleReturn = () => {
      onReturn();
    };
    document.addEventListener("visibilitychange", handleReturn);
    window.addEventListener("focus", handleReturn);
    return () => {
      document.removeEventListener("visibilitychange", handleReturn);
      window.removeEventListener("focus", handleReturn);
    };
  }, []);
  return () => {
    setArmed(true);
  };
};

interface PlanOverviewTabProps {
  serviceTypeId: string;
  planId: string;
  selectedPlan: Plan | null;
  teamPositionsQuery: ReadQueryState<TeamPositionGroup[]>;
  planTimesQuery: ReadQueryState<PlanTime[]>;
  getSlotIntentProps: GetIntentPrefetchProps<SlotRef>;
}

/** A plan's home: what's ready, what isn't, and a way into each view. */
export const PlanOverviewTab = ({
  serviceTypeId,
  planId,
  selectedPlan,
  teamPositionsQuery,
  planTimesQuery,
  getSlotIntentProps,
}: PlanOverviewTabProps) => {
  const plan: PlanRef = { serviceTypeId, planId };
  const armRosterRecheck = useRecheckRosterOnReturn({
    ...plan,
    seriesId: selectedPlan?.seriesId ?? null,
  });
  const planningCenterUrl = selectedPlan?.planningCenterUrl ?? null;
  const planItemsQuery = usePlanItems(serviceTypeId, planId);
  const { data: planItems } = planItemsQuery;
  const { data: teamPositionGroups } = teamPositionsQuery;
  const { data: planTimes } = planTimesQuery;

  const staffing =
    teamPositionGroups === undefined
      ? null
      : summarizeStaffing(teamPositionGroups);
  const order = planItems === undefined ? null : summarizeOrder(planItems);
  const schedule = planTimes === undefined ? null : summarizeTimes(planTimes);
  const checks = buildReadinessChecks({ staffing, order, schedule });
  const queries = [teamPositionsQuery, planItemsQuery, planTimesQuery];
  const isLoading = queries.some(
    (query) => query.data === undefined && query.error === null
  );
  const incomplete = queries.some((query) => query.error !== null);

  const columns = overviewColumns(
    staffing === null || order === null || schedule === null
      ? null
      : {
          people: staffing.openPositions.length + staffing.teams.length,
          songs: order.songs.length,
          times: schedule.times.length,
        }
  );

  return (
    <OverviewLayout
      readiness={
        <ReadinessCard
          plan={plan}
          checks={checks}
          isLoading={isLoading}
          incomplete={incomplete}
          planningCenterUrl={planningCenterUrl}
          onOpenPlanningCenter={armRosterRecheck}
        />
      }
      columns={columns}
      cards={{
        people: (
          <QueryDataBoundary
            query={teamPositionsQuery}
            title="Couldn't load people"
          >
            <PeopleCard
              plan={plan}
              staffing={staffing}
              getSlotIntentProps={getSlotIntentProps}
            />
          </QueryDataBoundary>
        ),
        songs: (
          <QueryDataBoundary query={planItemsQuery} title="Couldn't load songs">
            <SongsCard plan={plan} order={order} />
          </QueryDataBoundary>
        ),
        times: (
          <QueryDataBoundary query={planTimesQuery} title="Couldn't load times">
            <TimesCard plan={plan} schedule={schedule} />
          </QueryDataBoundary>
        ),
        files: (
          <PlanFilesBrowser
            key={`${serviceTypeId}:${planId}`}
            serviceTypeId={serviceTypeId}
            planId={planId}
            items={planItems ?? []}
          />
        ),
      }}
    />
  );
};
