import {
  readRetryDelay,
  retryTransientReadFailure,
} from "@pcobooster/client/query";
import { RateLimited } from "@pcobooster/contracts/faults/rate-limited";
import type { PeopleDashboardRoster } from "@pcobooster/contracts/http/people-schemas";
import {
  blockedTimesWindow,
  meetingTimes,
  peopleAway,
} from "@pcobooster/planning-center-models/blocked-times";
import type { TimeAway } from "@pcobooster/planning-center-models/blocked-times";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { readBlockedTimes } from "@/hooks/use-blocked-times";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { peopleDashboardRosterQueryOptions } from "@/hooks/use-people-dashboard";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
import type { WeekPlan } from "@/hooks/use-weeks";
import { queryKeys } from "@/lib/query-keys";
import { orNoAccess, readAllQuietly, readQuietly } from "@/lib/read-quietly";

/** Windows a large team waits through; each lets about forty more people be checked. */
const MAX_RATE_LIMITED_RETRIES = 8;

export interface AwayMember {
  readonly person: PeopleDashboardRoster["people"][number];
  readonly away: TimeAway;
}

/** Who is away, by plan id. */
export type TeamAway = ReadonlyMap<string, readonly AwayMember[]>;

/**
 * Who on a team is blocked out each week, scheduled or not, for people who can schedule. One
 * read of each member's blockouts covers every week. It loads after everything on screen.
 */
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
    queryFn: async ({ signal }): Promise<TeamAway | null> => {
      const roster = await orNoAccess(
        readQuietly(queryClient, peopleDashboardRosterQueryOptions, signal)
      );
      const team = roster?.teams.find(({ id }) => id === teamId);
      if (roster === undefined || team === undefined) {
        return null;
      }
      const planTimes = await readAllQuietly(
        queryClient,
        weeks.map(({ plan }) =>
          createPlanTimesQueryOptions(serviceTypeId, plan.id)
        ),
        signal
      );
      const plans = weeks.map(({ plan, dateKey }, index) => ({
        planId: plan.id,
        planDate: new Date(dateKey),
        times: planTimes[index] ?? [],
      }));
      const window = blockedTimesWindow(plans);
      if (window === null) {
        return null;
      }
      const memberIds = new Set(team.personIds);
      const members = roster.people.filter(({ id }) => memberIds.has(id));
      const blocked = await orNoAccess(
        readBlockedTimes(
          queryClient,
          members.map(({ id }) => id),
          window,
          signal
        )
      );
      if (blocked === undefined) {
        return null;
      }
      return new Map(
        plans.map(({ planId, planDate, times }) => [
          planId,
          peopleAway(members, blocked, {
            meetings: meetingTimes(times, planDate, orgTimeZone),
            planDate,
            orgTimeZone,
          }),
        ])
      );
    },
    enabled: onScreen && canSeePeople && abilities?.scheduleLedTeams === true,
    retry: (failureCount, error) =>
      error instanceof RateLimited
        ? failureCount < MAX_RATE_LIMITED_RETRIES
        : retryTransientReadFailure(failureCount, error),
    retryDelay: readRetryDelay,
  });
};
