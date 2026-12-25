import {
  readRetryDelay,
  retryTransientReadFailure,
} from "@pcobooster/client/query";
import { readTeamAway } from "@pcobooster/client/team-away";
import type { TeamAway } from "@pcobooster/client/team-away";
import { RateLimited } from "@pcobooster/contracts/faults/rate-limited";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { readBlockedTimes } from "@/hooks/use-blocked-times";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { peopleDashboardRosterQueryOptions } from "@/hooks/use-people-dashboard";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
import type { WeekPlan } from "@/hooks/use-weeks";
import { queryKeys } from "@/lib/query-keys";
import { readAllQuietly, readQuietly } from "@/lib/read-quietly";

/** Windows a large team waits through; each lets about forty more people be checked. */
const MAX_RATE_LIMITED_RETRIES = 8;

/** Who on a team is away each week, for people who can schedule. It loads after everything on screen. */
export const useTeamAway = ({
  serviceTypeId,
  teamId,
  weeks,
  onScreen,
}: {
  serviceTypeId: string;
  teamId: string;
  weeks: readonly WeekPlan[];
  /** Teams further down wait until they are scrolled to. */
  onScreen: boolean;
}) => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const abilities = useServiceTypeAbilities(serviceTypeId);
  const canSeePeople = useFeatureEnabled("people");
  return useQuery({
    queryKey: queryKeys.teamAway(
      teamId,
      weeks.map(({ plan }) => plan.id)
    ),
    queryFn: async ({ signal }): Promise<TeamAway | null> =>
      await readTeamAway(
        { teamId, weeks, orgTimeZone },
        {
          roster: async () =>
            await readQuietly(
              queryClient,
              peopleDashboardRosterQueryOptions,
              signal
            ),
          times: async (planIds) =>
            await readAllQuietly(
              queryClient,
              planIds.map((planId) =>
                createPlanTimesQueryOptions(serviceTypeId, planId)
              ),
              signal
            ),
          blockedTimes: async (personIds, window) =>
            await readBlockedTimes(queryClient, personIds, window, signal),
        }
      ),
    enabled: onScreen && canSeePeople && abilities?.scheduleLedTeams === true,
    retry: (failureCount, error) =>
      error instanceof RateLimited
        ? failureCount < MAX_RATE_LIMITED_RETRIES
        : retryTransientReadFailure(failureCount, error),
    retryDelay: readRetryDelay,
  });
};
