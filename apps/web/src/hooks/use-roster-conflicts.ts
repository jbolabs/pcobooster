import { inTurn } from "@pcobooster/client/quiet-reads";
import {
  blockedTimesWindow,
  serviceDays,
} from "@pcobooster/planning-center-models/blocked-times";
import type { BlockedTime } from "@pcobooster/planning-center-models/blocked-times";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import type { PlanView } from "@pcobooster/planning-center-models/plan-overview";
import {
  findRosterConflicts,
  scheduledPersonIds,
  sharesServiceStart,
} from "@pcobooster/planning-center-models/roster-conflicts";
import type {
  OtherPlanRoster,
  RosterConflict,
} from "@pcobooster/planning-center-models/roster-conflicts";
import { parsePlanDate } from "@pcobooster/planning-center-models/service-plans";
import type {
  Plan,
  PlanTime,
  ServiceType,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { readBlockedTimes } from "@/hooks/use-blocked-times";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import {
  usePlanningCenterAccess,
  useServiceTypeAbilities,
} from "@/hooks/use-planning-center-access";
import { createPlansQueryOptions } from "@/hooks/use-plans";
import { loadServiceTypes } from "@/hooks/use-service-types";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { queryKeys } from "@/lib/query-keys";
import { orNoAccess, readQuietly } from "@/lib/read-quietly";
import { isUpcoming } from "@/lib/schedule/upcoming";

interface PlanToCheck {
  planId: string;
  times: readonly PlanTime[];
  /** Calendar days the plan has services on. */
  days: ReadonlySet<string>;
  orgTimeZone: string;
}

/**
 * Rosters of the plans with a service starting when one of this plan's does. Lists cost a
 * request per service type and are usually cached; only plans on the same day are asked for
 * their times, and only those sharing a start for their roster.
 */
const readSameTimePlans = async (
  queryClient: QueryClient,
  { planId, times, days, orgTimeZone }: PlanToCheck,
  signal: AbortSignal
): Promise<OtherPlanRoster[]> => {
  const isSameDay = ({ id, sortDate }: Plan) => {
    const date = parsePlanDate(sortDate);
    return (
      id !== planId &&
      date !== null &&
      days.has(formatCalendarDayInTimeZone(date, orgTimeZone))
    );
  };
  const readPlan = async (
    serviceType: ServiceType,
    plan: Plan
  ): Promise<OtherPlanRoster[]> => {
    const otherTimes = await readQuietly(
      queryClient,
      createPlanTimesQueryOptions(serviceType.id, plan.id),
      signal
    );
    if (!sharesServiceStart(times, otherTimes)) {
      return [];
    }
    const groups = await readQuietly(
      queryClient,
      createTeamPositionsQueryOptions(
        serviceType.id,
        plan.id,
        plan.seriesId ?? null
      ),
      signal
    );
    return [{ serviceTypeName: serviceType.name, times: otherTimes, groups }];
  };
  const serviceTypes = await loadServiceTypes(queryClient);
  const rosters = await inTurn(serviceTypes, async (serviceType) => {
    const plans = await orNoAccess(
      readQuietly(queryClient, createPlansQueryOptions(serviceType.id), signal)
    );
    const read = await inTurn(
      (plans ?? []).filter(isSameDay),
      async (plan) => (await orNoAccess(readPlan(serviceType, plan))) ?? []
    );
    return read.flat();
  });
  return rosters.flat();
};

export interface RosterConflicts {
  /** What is known so far, by person id. */
  byPersonId: ReadonlyMap<string, RosterConflict>;
  /** Only `checked` means that nobody else has a conflict. */
  status: "checking" | "checked" | "failed";
}

const NO_GROUPS: TeamPositionGroup[] = [];
const NO_TIMES: PlanTime[] = [];
const NO_PLANS: OtherPlanRoster[] = [];
const NOBODY_BLOCKED: ReadonlyMap<string, readonly BlockedTime[]> = new Map();
const NO_CONFLICTS: RosterConflicts = {
  byPersonId: new Map(),
  status: "checked",
};

/**
 * Who on an upcoming plan blocked out one of their times or serves elsewhere at the same time, for people
 * who can schedule. It loads after everything on screen, and fills in as each part answers.
 */
export const useRosterConflicts = ({
  view,
  serviceTypeId,
  planId,
  dateKey,
  groups = NO_GROUPS,
  times,
}: {
  /** Only Overview and Lineup show conflicts. */
  view: PlanView;
  serviceTypeId: string;
  planId: string;
  /** The plan's sort instant as an ISO string. */
  dateKey: string | null;
  groups: TeamPositionGroup[] | undefined;
  times: PlanTime[] | undefined;
}): RosterConflicts => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const access = usePlanningCenterAccess();
  const abilities = useServiceTypeAbilities(serviceTypeId);
  const personIds = useMemo(() => scheduledPersonIds(groups), [groups]);
  const wanted =
    (view === "overview" || view === "lineup") &&
    dateKey !== null &&
    isUpcoming(dateKey) &&
    personIds.length > 0 &&
    (access.status === "loading" || abilities?.scheduleLedTeams === true);
  const ready = wanted && abilities !== null;

  // Both read again on every visit: their parts are cached, and other screens' writes keep
  // those current, so a fixed conflict is gone when the scheduler comes back.
  const planDate = useMemo(() => new Date(dateKey ?? 0), [dateKey]);
  const blockedWindow = useMemo(
    () =>
      times === undefined ? null : blockedTimesWindow([{ planDate, times }]),
    [planDate, times]
  );
  const blockouts = useQuery({
    queryKey: queryKeys.rosterBlockouts(planId, blockedWindow, personIds),
    queryFn: async ({ signal }) =>
      blockedWindow === null
        ? NOBODY_BLOCKED
        : await readBlockedTimes(queryClient, personIds, blockedWindow, signal),
    enabled: ready && blockedWindow !== null,
    // Someone added or removed leaves what is known about everyone else.
    placeholderData: (previous, query) =>
      query?.queryKey[1] === planId ? previous : undefined,
  });
  const sameTime = useQuery({
    queryKey: queryKeys.sameTimePlans(
      planId,
      (times ?? NO_TIMES).map(
        ({ id, timeType, startsAt }) =>
          `${id}:${timeType}:${startsAt.toISOString()}`
      )
    ),
    queryFn: async ({ signal }) =>
      await readSameTimePlans(
        queryClient,
        {
          planId,
          times: times ?? NO_TIMES,
          days: serviceDays(times ?? NO_TIMES, planDate, orgTimeZone),
          orgTimeZone,
        },
        signal
      ),
    enabled: ready && times !== undefined,
  });

  const blockedByPersonId = blockouts.data ?? NOBODY_BLOCKED;
  const otherPlans = sameTime.data ?? NO_PLANS;
  const byPersonId = useMemo(
    () =>
      findRosterConflicts(
        { groups, times: times ?? NO_TIMES, planDate, orgTimeZone },
        { blockedByPersonId, otherPlans }
      ),
    [blockedByPersonId, groups, orgTimeZone, otherPlans, planDate, times]
  );
  if (!wanted) {
    return NO_CONFLICTS;
  }
  const parts = [blockouts, sameTime];
  if (parts.some(({ isError }) => isError)) {
    return { byPersonId, status: "failed" };
  }
  return {
    byPersonId,
    status: parts.some(
      ({ data, isPlaceholderData }) => data === undefined || isPlaceholderData
    )
      ? "checking"
      : "checked",
  };
};
