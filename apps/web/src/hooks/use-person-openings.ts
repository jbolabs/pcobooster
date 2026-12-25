import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import { serviceTypeAbilities } from "@pcobooster/planning-center-models/access";
import {
  isAwayFor,
  plansTheyMayServe,
} from "@pcobooster/planning-center-models/person-availability";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type {
  ServiceType,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import { useQueries, useQuery } from "@tanstack/react-query";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { peopleDashboardRosterQueryOptions } from "@/hooks/use-people-dashboard";
import type { PersonBlockoutsQuery } from "@/hooks/use-person-blockouts";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import { usePlanningCenterAccess } from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";
import { teamPositionPeopleQueryOptions } from "@/hooks/use-team-position-people";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { useUpcomingPlans } from "@/hooks/use-upcoming-plans";
import { isWaiting } from "@/lib/is-waiting";
import { readFailureOf } from "@/lib/load-failure";
import { openingsFor, positionIdsOf } from "@/lib/person-openings";

const NO_SERVICE_TYPES: ServiceType[] = [];

export interface PersonOpening {
  key: string;
  plan: ServicePlanRow;
  position: TeamPosition;
}

/** Whether the signed-in person can schedule anyone, in any service type. */
export const useCanSchedule = (): boolean => {
  const { snapshot, demo } = usePlanningCenterAccess();
  const { data: serviceTypes = NO_SERVICE_TYPES } = useServiceTypes();
  return (
    snapshot !== null &&
    !demo &&
    serviceTypes.some(
      ({ id }) => serviceTypeAbilities(snapshot, id).scheduleLedTeams
    )
  );
};

/**
 * Open positions someone could take on their next `planLimit` free plans, soonest first. Plans
 * they are away for or have declined are left out before any plan's roster is read.
 */
export const usePersonOpenings = (
  { id: personId, rhythm }: Pick<PeopleDashboardPerson, "id" | "rhythm">,
  {
    blockouts,
    planLimit,
    now,
  }: { blockouts: PersonBlockoutsQuery; planLimit: number; now: Date }
) => {
  const orgTimeZone = useOrganizationTimeZone();
  const { snapshot } = usePlanningCenterAccess();
  const { data: serviceTypes = NO_SERVICE_TYPES } = useServiceTypes();
  const roster = useQuery(peopleDashboardRosterQueryOptions);
  const ledTeamIds = new Set(roster.data?.ledTeamIds);
  const teams = (roster.data?.teams ?? []).filter(
    ({ id, serviceTypeId, personIds }) => {
      if (
        snapshot === null ||
        serviceTypeId === null ||
        !personIds.includes(personId)
      ) {
        return false;
      }
      const { scheduleAllTeams, scheduleLedTeams } = serviceTypeAbilities(
        snapshot,
        serviceTypeId
      );
      return scheduleAllTeams || (scheduleLedTeams && ledTeamIds.has(id));
    }
  );
  const teamPositions = useQueries({
    queries: teams.map(({ id }) => teamPositionPeopleQueryOptions(id)),
  });
  const positionIds = new Set(
    teamPositions.flatMap(({ data }) =>
      positionIdsOf(data?.positions ?? [], personId)
    )
  );
  const serviceTypeIds = new Set(
    teams.flatMap(({ serviceTypeId }, index) =>
      positionIdsOf(teamPositions[index]?.data?.positions ?? [], personId)
        .length === 0
        ? []
        : [serviceTypeId]
    )
  );
  const upcoming = useUpcomingPlans(
    serviceTypes.filter(({ id }) => serviceTypeIds.has(id)),
    { enabled: true, now }
  );
  const positionsLoading = isWaiting(roster) || teamPositions.some(isWaiting);
  // Every list has to answer first, or a later one would push plans out of the limit.
  const ready =
    !positionsLoading && !upcoming.loading && blockouts.data !== undefined;
  const possible = ready
    ? plansTheyMayServe(
        upcoming.plans,
        { blockouts: blockouts.data, declinedDays: rhythm.declinedAhead },
        now,
        orgTimeZone
      )
    : [];
  const shown = possible.slice(0, planLimit);
  const timed = shown.flatMap(({ plan, needsTimes }) =>
    needsTimes ? [plan] : []
  );
  const planTimes = useQueries({
    queries: timed.map(({ serviceTypeId, planId }) =>
      createPlanTimesQueryOptions(serviceTypeId, planId)
    ),
  });
  const timesByPlanId = new Map(
    timed.map(({ planId }, index) => [planId, planTimes[index]?.data])
  );
  const plans = shown.flatMap(({ plan, needsTimes }) => {
    if (!needsTimes) {
      return [plan];
    }
    const times = timesByPlanId.get(plan.planId);
    return times === undefined ||
      isAwayFor(plan.sortDate, times, blockouts.data ?? [], orgTimeZone)
      ? []
      : [plan];
  });
  const rosters = useQueries({
    queries: plans.map(({ serviceTypeId, planId, seriesId }) =>
      createTeamPositionsQueryOptions(serviceTypeId, planId, seriesId)
    ),
  });
  const openings = plans.flatMap((plan, index): PersonOpening[] =>
    openingsFor(rosters[index]?.data ?? [], personId, positionIds).map(
      (position) => ({
        key: `${plan.planId}:${position.id}`,
        plan,
        position,
      })
    )
  );
  const reads = [roster, blockouts, ...teamPositions, ...planTimes, ...rosters];
  const failure = upcoming.failure ?? readFailureOf(reads);
  return {
    openings,
    loading:
      (!ready && failure === null) ||
      [...planTimes, ...rosters].some(isWaiting),
    failure,
    hasMorePlans: possible.length > planLimit,
  };
};
