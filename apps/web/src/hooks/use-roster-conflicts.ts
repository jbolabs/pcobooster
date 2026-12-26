import type {
  BlockedTimesByPerson,
  BlockedTimesWindow,
} from "@pcobooster/client/blocked-times";
import { retryHeldBackRead } from "@pcobooster/client/quiet-reads";
import { blockedTimesWindow } from "@pcobooster/planning-center-models/blocked-times";
import type { PlanView } from "@pcobooster/planning-center-models/plan-overview";
import {
  findRosterConflicts,
  scheduledPersonIds,
} from "@pcobooster/planning-center-models/roster-conflicts";
import type {
  OtherPlanRoster,
  RosterConflict,
} from "@pcobooster/planning-center-models/roster-conflicts";
import type {
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import type { ReadQueryState } from "@/components/query-data-boundary";
import { readBlockedTimes } from "@/hooks/use-blocked-times";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import {
  usePlanningCenterAccess,
  useServiceTypeAbilities,
} from "@/hooks/use-planning-center-access";
import { useSameTimePlans } from "@/hooks/use-same-time-plans";
import { readFailureOf } from "@/lib/load-failure";
import type { LoadFailure } from "@/lib/load-failure";
import { queryKeys } from "@/lib/query-keys";
import { isUpcoming } from "@/lib/schedule/upcoming";

export interface RosterConflicts {
  /** What is known so far, by person id. */
  byPersonId: ReadonlyMap<string, RosterConflict>;
  /** Only `checked` means that nobody else has a conflict. */
  status: "checking" | "checked" | "failed";
  /** The way to try a failed check again. */
  failure: LoadFailure | null;
}

const NO_GROUPS: TeamPositionGroup[] = [];
const NO_TIMES: PlanTime[] = [];
const NO_PLANS: OtherPlanRoster[] = [];
const NOBODY_BLOCKED: BlockedTimesByPerson = new Map();
const NO_CONFLICTS: RosterConflicts = {
  byPersonId: new Map(),
  status: "checked",
  failure: null,
};

/** When people on a plan are blocked out, filled in batch by batch, teams this person leads first. */
const useRosterBlockouts = ({
  planId,
  groups,
  personIds,
  blockedWindow,
  enabled,
}: {
  planId: string;
  groups: TeamPositionGroup[];
  personIds: string[];
  /** Null until the plan's times load. */
  blockedWindow: BlockedTimesWindow | null;
  enabled: boolean;
}) => {
  const queryClient = useQueryClient();
  const { snapshot } = usePlanningCenterAccess();
  const queryKey = queryKeys.rosterBlockouts(planId, blockedWindow, personIds);
  return useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      if (blockedWindow === null) {
        return NOBODY_BLOCKED;
      }
      const ledTeamIds = new Set(
        snapshot?.services.status === "granted"
          ? snapshot.services.ledTeamIds
          : []
      );
      const onLedTeams = scheduledPersonIds(
        groups.filter(({ teamId }) => ledTeamIds.has(teamId))
      );
      return await readBlockedTimes(
        queryClient,
        [...new Set([...onLedTeams, ...personIds])],
        blockedWindow,
        {
          signal,
          onProgress: (known) => {
            queryClient.setQueryData<BlockedTimesByPerson>(
              queryKey,
              (earlier) => new Map([...(earlier ?? []), ...known])
            );
          },
        }
      );
    },
    enabled: enabled && blockedWindow !== null,
    retry: retryHeldBackRead,
    // Someone added or removed leaves what is known about everyone else.
    placeholderData: (previous, query) =>
      query?.queryKey[1] === planId ? previous : undefined,
  });
};

/**
 * Who on an upcoming plan blocked out one of their times or serves elsewhere at the same time, for people
 * who can schedule. It loads after everything on screen, and fills in as people are checked.
 */
export const useRosterConflicts = ({
  view,
  serviceTypeId,
  planId,
  dateKey,
  groups = NO_GROUPS,
  timesQuery,
}: {
  /** Only Overview and Lineup show conflicts. */
  view: PlanView;
  serviceTypeId: string;
  planId: string;
  /** The plan's sort instant as an ISO string. */
  dateKey: string | null;
  groups: TeamPositionGroup[] | undefined;
  timesQuery: ReadQueryState<PlanTime[]>;
}): RosterConflicts => {
  const times = timesQuery.data;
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
  const blockouts = useRosterBlockouts({
    planId,
    groups,
    personIds,
    blockedWindow,
    enabled: ready,
  });
  const sameTime = useSameTimePlans({
    planId,
    planDate,
    times,
    enabled: ready,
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
  // Both parts wait for the plan's times, so without those neither is ever checked.
  const failure = readFailureOf([timesQuery, ...parts]);
  if (failure !== null || parts.some(({ isError }) => isError)) {
    return { byPersonId, status: "failed", failure };
  }
  const isChecking =
    parts.some(
      ({ data, isPlaceholderData }) => data === undefined || isPlaceholderData
    ) || personIds.some((personId) => !blockedByPersonId.has(personId));
  return {
    byPersonId,
    status: isChecking ? "checking" : "checked",
    failure: null,
  };
};
