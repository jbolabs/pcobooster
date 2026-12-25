import { serviceTypeAbilities } from "@pcobooster/planning-center-models/access";
import {
  isAwayFor,
  plansTheyMayServe,
} from "@pcobooster/planning-center-models/person-availability";
import {
  openingsFor,
  positionIdsOf,
  teamsToSchedule,
} from "@pcobooster/planning-center-models/person-openings";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";

import { sharedReads, useProductClient } from "../../app-shell/queries";
import {
  useVisibleQueries,
  useVisibleQuery,
} from "../../app-shell/visible-queries";
import { useOrgTimeZone } from "../../lib/environment";
import { planReads } from "../plan/reads";
import type { PlanIds } from "../plan/reads";
import { useUpcomingPlans } from "../songs/use-editable-plans";
import { peopleReads } from "./reads";
import type { DashboardPerson } from "./types";

/** An open position on a plan ahead that someone could take. */
export interface PersonOpening {
  readonly key: string;
  readonly ids: PlanIds;
  readonly plan: ServicePlanRow & { sortDate: Date };
  readonly position: TeamPosition;
  readonly teamName: string;
}

const idsOf = ({
  serviceTypeId,
  planId,
  seriesId,
}: ServicePlanRow): PlanIds => ({
  serviceTypeId,
  planId,
  seriesId: seriesId ?? undefined,
});

/** Whether this account can schedule anyone, in any service type; never in the demo. */
export const useCanSchedule = (): boolean => {
  const context = useProductClient();
  const { data: snapshot } = useVisibleQuery(planReads.access(context));
  const { data: accounts } = useVisibleQuery(sharedReads.accounts(context));
  const { data: types } = useVisibleQuery(planReads.serviceTypes(context));
  return (
    snapshot !== undefined &&
    accounts?.demo === false &&
    (types ?? []).some(
      ({ id }) => serviceTypeAbilities(snapshot, id).scheduleLedTeams
    )
  );
};

/**
 * Open positions someone could take on their next `planLimit` free plans, soonest first. Plans
 * they are away for or have declined are left out before any plan's roster is read.
 */
export const usePersonOpenings = (
  { id: personId, rhythm }: Pick<DashboardPerson, "id" | "rhythm">,
  { planLimit, now }: { planLimit: number; now: Date }
) => {
  const context = useProductClient();
  const zone = useOrgTimeZone();
  const access = useVisibleQuery(planReads.access(context));
  const types = useVisibleQuery(planReads.serviceTypes(context));
  const roster = useVisibleQuery(peopleReads.roster(context));
  const blockouts = useVisibleQuery(peopleReads.blockouts(context, personId));
  const teams =
    access.data === undefined || roster.data === undefined
      ? []
      : teamsToSchedule(
          roster.data.teams,
          personId,
          access.data,
          new Set(roster.data.ledTeamIds)
        );
  const teamPositions = useVisibleQueries({
    queries: teams.map(({ id }) => peopleReads.teamPositions(context, id)),
  });
  const filled = teams.map(({ serviceTypeId }, index) => ({
    serviceTypeId,
    positionIds: positionIdsOf(
      teamPositions[index]?.data?.positions ?? [],
      personId
    ),
  }));
  const positionIds = new Set(filled.flatMap((team) => team.positionIds));
  const serviceTypeIds = new Set(
    filled.flatMap((team) =>
      team.positionIds.length === 0 ? [] : [team.serviceTypeId]
    )
  );
  const upcoming = useUpcomingPlans(
    (types.data ?? []).filter(({ id }) => serviceTypeIds.has(id)),
    now
  );
  const first = [access, types, roster, blockouts, ...teamPositions];
  // Every list has to answer first, or a later one would push plans out of the limit.
  const ready =
    first.every(({ data }) => data !== undefined) && !upcoming.isPending;
  const possible = ready
    ? plansTheyMayServe(
        upcoming.plans,
        {
          blockouts: blockouts.data ?? [],
          declinedDays: rhythm.declinedAhead,
        },
        now,
        zone
      )
    : [];
  const shown = possible.slice(0, planLimit);
  const timed = shown.flatMap(({ plan, needsTimes }) =>
    needsTimes ? [plan] : []
  );
  const times = useVisibleQueries({
    queries: timed.map((plan) => planReads.times(context, idsOf(plan))),
  });
  const timesByPlanId = new Map(
    timed.map(({ planId }, index) => [planId, times[index]?.data])
  );
  const plans = shown.flatMap(({ plan, needsTimes }) => {
    if (!needsTimes) {
      return [plan];
    }
    const planTimes = timesByPlanId.get(plan.planId);
    return planTimes === undefined ||
      isAwayFor(plan.sortDate, planTimes, blockouts.data ?? [], zone)
      ? []
      : [plan];
  });
  const rosters = useVisibleQueries({
    queries: plans.map((plan) => planReads.groups(context, idsOf(plan))),
  });
  const openings = plans.flatMap((plan, index): PersonOpening[] => {
    const groups = rosters[index]?.data ?? [];
    return openingsFor(groups, personId, positionIds).map((position) => ({
      key: `${plan.planId}:${position.id}`,
      ids: idsOf(plan),
      plan,
      position,
      teamName:
        groups.find(({ teamId }) => teamId === position.teamId)?.teamName ?? "",
    }));
  });
  const reads = [...first, ...times, ...rosters];
  const error =
    upcoming.error ?? reads.find(({ isError }) => isError)?.error ?? null;
  return {
    openings,
    isLoading:
      error === null &&
      (!ready || [...times, ...rosters].some(({ isPending }) => isPending)),
    error,
    hasMorePlans: possible.length > planLimit,
    retry: () => {
      upcoming.retry();
      for (const read of reads) {
        if (read.isError) {
          void read.refetch();
        }
      }
    },
  };
};
