import type { Plan } from "@pcobooster/contracts/http/catalog";
import { usesRoster } from "@pcobooster/planning-center-models/open-seats";
import {
  buildReadinessChecks,
  summarizeOrder,
  summarizeStaffing,
  summarizeTimes,
} from "@pcobooster/planning-center-models/plan-overview";
import type { PlanStaffing } from "@pcobooster/planning-center-models/plan-overview";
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
import type { PickerSeat } from "@/components/schedule/seat-picker";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { usePlanItems } from "@/hooks/use-plan-items";
import { toPlanDateKey } from "@/hooks/use-position-candidates";
import type { RosterConflicts } from "@/hooks/use-roster-conflicts";
import { readFailureOf } from "@/lib/load-failure";
import { queryKeys } from "@/lib/query-keys";
import { isUpcoming } from "@/lib/schedule/upcoming";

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
  conflicts: RosterConflicts;
  getSlotIntentProps: GetIntentPrefetchProps<SlotRef>;
}

/** A plan's home: what's ready, what isn't, and a way into each view. */
export const PlanOverviewTab = ({
  serviceTypeId,
  planId,
  selectedPlan,
  teamPositionsQuery,
  planTimesQuery,
  conflicts,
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
  const dateKey = toPlanDateKey(selectedPlan?.sortDate ?? null);
  const seatFor = ({
    teamId,
    positionId,
  }: PlanStaffing["openPositions"][number]): PickerSeat | null => {
    const position = teamPositionGroups
      ?.find((group) => group.teamId === teamId)
      ?.positions.find(({ id }) => id === positionId);
    return dateKey !== null &&
      isUpcoming(dateKey) &&
      position !== undefined &&
      usesRoster(position)
      ? { ...plan, dateKey, position }
      : null;
  };
  const order = planItems === undefined ? null : summarizeOrder(planItems);
  const schedule = planTimes === undefined ? null : summarizeTimes(planTimes);
  const checks = buildReadinessChecks({
    staffing,
    order,
    schedule,
    peopleInConflict: conflicts.byPersonId.size,
  });
  const queries = [teamPositionsQuery, planItemsQuery, planTimesQuery];
  const isLoading = queries.some(
    (query) => query.data === undefined && query.error === null
  );
  const incomplete = readFailureOf(queries) !== null;

  return (
    <OverviewLayout
      readiness={
        <ReadinessCard
          plan={plan}
          checks={checks}
          isLoading={isLoading}
          incomplete={incomplete}
          conflictStatus={conflicts.status}
          planningCenterUrl={planningCenterUrl}
          onOpenPlanningCenter={armRosterRecheck}
        />
      }
      staffing={staffing}
      order={order}
      schedule={schedule}
      people={
        <QueryDataBoundary
          query={teamPositionsQuery}
          title="Couldn’t load people"
        >
          <PeopleCard
            plan={plan}
            staffing={staffing}
            seatFor={seatFor}
            getSlotIntentProps={getSlotIntentProps}
          />
        </QueryDataBoundary>
      }
      songs={
        <QueryDataBoundary query={planItemsQuery} title="Couldn’t load songs">
          <SongsCard plan={plan} order={order} />
        </QueryDataBoundary>
      }
      times={
        <QueryDataBoundary query={planTimesQuery} title="Couldn’t load times">
          <TimesCard plan={plan} schedule={schedule} />
        </QueryDataBoundary>
      }
      files={
        <PlanFilesBrowser
          key={`${serviceTypeId}:${planId}`}
          serviceTypeId={serviceTypeId}
          planId={planId}
          items={planItems ?? []}
        />
      }
    />
  );
};
