import {
  readRetryDelay,
  retryTransientReadFailure,
} from "@pcobooster/client/query";
import { orNoAccess } from "@pcobooster/client/quiet-reads";
import { RateLimited } from "@pcobooster/contracts/faults/rate-limited";
import type { PeopleDashboardRoster } from "@pcobooster/contracts/http/people-schemas";
import {
  blockedTimesWindow,
  meetingTimes,
  peopleAway,
} from "@pcobooster/planning-center-models/blocked-times";
import type {
  BlockedTime,
  TimeAway,
} from "@pcobooster/planning-center-models/blocked-times";
import { findRosterConflicts } from "@pcobooster/planning-center-models/roster-conflicts";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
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

export interface AwayMember {
  readonly person: PeopleDashboardRoster["people"][number];
  readonly away: TimeAway;
}

export interface TeamAway {
  /** Everyone on the team, scheduled or not. */
  readonly members: readonly AwayMember["person"][];
  /** Who is away, by plan id. */
  readonly byPlanId: ReadonlyMap<string, readonly AwayMember[]>;
  readonly blockedByPersonId: ReadonlyMap<string, readonly BlockedTime[]>;
  readonly timesByPlanId: ReadonlyMap<string, readonly PlanTime[]>;
}

const NO_CONFLICTS: ReadonlyMap<string, RosterConflict> = new Map();

/** Members scheduled on a week's plan who are away for their own times there, by person id. */
export const weekConflicts = (
  away: TeamAway | null | undefined,
  {
    plan,
    dateKey,
    groups,
  }: Pick<WeekPlan, "dateKey" | "groups"> & {
    readonly plan: Pick<WeekPlan["plan"], "id">;
  },
  orgTimeZone: string
): ReadonlyMap<string, RosterConflict> => {
  const times = away?.timesByPlanId.get(plan.id);
  return away === null || away === undefined || times === undefined
    ? NO_CONFLICTS
    : findRosterConflicts(
        {
          groups: groups ?? [],
          times,
          planDate: new Date(dateKey),
          orgTimeZone,
        },
        { blockedByPersonId: away.blockedByPersonId, otherPlans: [] }
      );
};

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
      return {
        members,
        byPlanId: new Map(
          plans.map(({ planId, planDate, times }) => [
            planId,
            peopleAway(members, blocked, {
              meetings: meetingTimes(times, planDate, orgTimeZone),
              planDate,
              orgTimeZone,
            }),
          ])
        ),
        blockedByPersonId: blocked,
        timesByPlanId: new Map(
          plans.map(({ planId, times }) => [planId, times])
        ),
      };
    },
    enabled: onScreen && canSeePeople && abilities?.scheduleLedTeams === true,
    retry: (failureCount, error) =>
      error instanceof RateLimited
        ? failureCount < MAX_RATE_LIMITED_RETRIES
        : retryTransientReadFailure(failureCount, error),
    retryDelay: readRetryDelay,
  });
};
