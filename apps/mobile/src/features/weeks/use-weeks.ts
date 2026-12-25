import {
  readRetryDelay,
  retryTransientReadFailure,
} from "@pcobooster/client/query";
import { createQuietReads } from "@pcobooster/client/quiet-reads";
import { readTeamAway } from "@pcobooster/client/team-away";
import type { PlanWeek, TeamAway } from "@pcobooster/client/team-away";
import { RateLimited } from "@pcobooster/contracts/faults/rate-limited";
import type { Plan } from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";

import { sharedReads, useProductClient } from "../../app-shell/queries";
import {
  useVisibleQueries,
  useVisibleQuery,
} from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { peopleReads } from "../people/reads";
import { rosterAccess } from "../plan/access";
import { nextPlans } from "../plan/lineup-weeks";
import { planReads } from "../plan/reads";
import { blockedTimesKeys, readBlockedTimes } from "../plan/roster-conflicts";

/** Windows a large team waits through; each lets about forty more people be checked. */
const MAX_RATE_LIMITED_RETRIES = 8;
const NO_PLANS: Plan[] = [];

export interface Week extends PlanWeek {
  readonly plan: Plan;
}

/** One service type's next plans, each with its positions as they load. */
export const useWeeks = () => {
  const context = useProductClient();
  const cache = useQueryClient();
  const clock = useClock();
  const params = useLocalSearchParams<{ serviceTypeId?: string }>();
  const [chosen, setChosen] = useState<string | null>(null);
  const types = useVisibleQuery(planReads.serviceTypes(context));
  const serviceTypes = types.data ?? [];
  const serviceTypeId =
    chosen ?? params.serviceTypeId ?? serviceTypes[0]?.id ?? "";
  // Fixed for the visit, so a plan starting now doesn't drop out from under a finger.
  const openedAt = useMemo(() => clock.now(), [clock]);
  const plans = useVisibleQuery({
    ...planReads.plans(context, serviceTypeId),
    enabled: serviceTypeId !== "",
  });
  const upcoming = nextPlans(plans.data ?? NO_PLANS, openedAt);
  const rosters = useVisibleQueries({
    queries: upcoming.map(({ plan }) =>
      planReads.groups(context, {
        serviceTypeId,
        planId: plan.id,
        seriesId: plan.seriesId ?? undefined,
      })
    ),
  });
  return {
    serviceTypes,
    serviceTypeId,
    weeks: upcoming.map(({ plan, date }, index): Week => ({
      plan,
      dateKey: date.toISOString(),
      groups: rosters[index]?.data,
    })),
    isPending: plans.isPending || rosters.some(({ isPending }) => isPending),
    error: plans.error ?? rosters.find(({ isError }) => isError)?.error ?? null,
    choose: setChosen,
    refresh: async () => {
      await cache.invalidateQueries({
        queryKey: blockedTimesKeys.batches(context.scope),
      });
      void cache.invalidateQueries({
        queryKey: blockedTimesKeys.teams(context.scope),
      });
      await Promise.all([
        plans.refetch(),
        ...rosters.map(async (roster) => await roster.refetch()),
      ]);
    },
  };
};

export type WeeksModel = ReturnType<typeof useWeeks>;

/** Who on a team is away each week, for people who can schedule. It waits for the rosters. */
export const useTeamAway = (
  serviceTypeId: string,
  teamId: string,
  weeks: readonly Week[]
): TeamAway | null | undefined => {
  const context = useProductClient();
  const cache = useQueryClient();
  const orgTimeZone = useOrgTimeZone();
  const access = useVisibleQuery(sharedReads.access(context));
  const accounts = useVisibleQuery(sharedReads.accounts(context));
  const { readAllQuietly, readQuietly } = useMemo(
    () => createQuietReads(context.scheduler),
    [context.scheduler]
  );
  const { data } = useVisibleQuery({
    queryKey: [
      ...blockedTimesKeys.teams(context.scope),
      teamId,
      weeks.map(({ plan }) => plan.id),
    ],
    queryFn: async ({ signal }) =>
      await readTeamAway(
        { teamId, weeks, orgTimeZone },
        {
          roster: async () =>
            await readQuietly(cache, peopleReads.roster(context), signal),
          times: async (planIds) =>
            await readAllQuietly(
              cache,
              planIds.map((planId) =>
                planReads.times(context, { serviceTypeId, planId })
              ),
              signal
            ),
          blockedTimes: async (personIds, window) =>
            await readBlockedTimes(context, cache, personIds, window, signal),
        }
      ),
    enabled:
      weeks.every(({ groups }) => groups !== undefined) &&
      access.data !== undefined &&
      accounts.data !== undefined &&
      rosterAccess(access.data, serviceTypeId, accounts.data.demo).canSchedule,
    retry: (failureCount, error) =>
      error instanceof RateLimited
        ? failureCount < MAX_RATE_LIMITED_RETRIES
        : retryTransientReadFailure(failureCount, error),
    retryDelay: readRetryDelay,
  });
  return data;
};
