import { failureStatus } from "@pcobooster/client/product-client";
import { speculativeQuery } from "@pcobooster/client/query";
import { PEOPLE_CANDIDATE_DETAILS_BATCH_SIZE } from "@pcobooster/contracts/people";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { chunkPersonIds } from "@pcobooster/planning-center-models/candidate-list";
import type { PlanView } from "@pcobooster/planning-center-models/plan-overview";
import {
  findRosterConflicts,
  scheduledPersonIds,
  serviceDays,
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
import type {
  QueryClient,
  QueryFunctionContext,
  QueryKey,
} from "@tanstack/react-query";
import { useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import {
  usePlanningCenterAccess,
  useServiceTypeAbilities,
} from "@/hooks/use-planning-center-access";
import { createPlansQueryOptions } from "@/hooks/use-plans";
import { createCandidateDetailsQueryOptions } from "@/hooks/use-position-candidates";
import { loadServiceTypes } from "@/hooks/use-service-types";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { isQueryFresh } from "@/lib/intent-prefetch";
import { queryKeys } from "@/lib/query-keys";
import { requestScheduler } from "@/lib/request-priority";
import { isUpcoming } from "@/lib/schedule/upcoming";

const FORBIDDEN_STATUS = 403;
const NOT_FOUND_STATUS = 404;

interface ReadOptions<Data> {
  queryKey: QueryKey;
  queryFn: (context: QueryFunctionContext) => Promise<Data>;
  staleTime: number;
}

/**
 * One read in the speculative lane, sharing the cache with the screens that show it. Nothing
 * observes the read itself, so it stays behind what the user is waiting on. A held-back read
 * fails, and the query that needs it tries again once Planning Center's window has passed.
 */
const readQuietly = async <Data>(
  queryClient: QueryClient,
  options: ReadOptions<Data>,
  signal: AbortSignal
): Promise<Data> => {
  const quiet = speculativeQuery({ ...options, retry: false });
  if (isQueryFresh(queryClient, options.queryKey, options.staleTime)) {
    return await queryClient.query(quiet);
  }
  // The scheduler swallows failures and drops the read once the page is left.
  const reads: Promise<Data>[] = [];
  await requestScheduler.runSpeculative(async () => {
    const read = queryClient.query(quiet);
    reads.push(read);
    await read;
  }, signal);
  const [read] = reads;
  if (read === undefined) {
    signal.throwIfAborted();
    throw new Error("The read was dropped before its turn.");
  }
  return await read;
};

/** Each result in turn, so one page's checks never fan out. */
const inTurn = async <Item, Result>(
  [first, ...rest]: readonly Item[],
  read: (item: Item) => Promise<Result>
): Promise<Result[]> =>
  first === undefined ? [] : [await read(first), ...(await inTurn(rest, read))];

/** A service type the person can't open has nothing to say; every other failure is one. */
const orNoAccess = async <Data>(
  read: Promise<Data>
): Promise<Data | undefined> => {
  try {
    return await read;
  } catch (error) {
    const status = error instanceof Error ? failureStatus(error) : undefined;
    if (status === FORBIDDEN_STATUS || status === NOT_FOUND_STATUS) {
      return undefined;
    }
    throw error;
  }
};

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
const NO_CONFLICTS: RosterConflicts = {
  byPersonId: new Map(),
  status: "checked",
};

/**
 * Who on an upcoming plan blocked the day out or serves elsewhere at the same time, for people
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
  const blockouts = useQuery({
    queryKey: queryKeys.rosterBlockouts(planId, dateKey, personIds),
    queryFn: async ({ signal }) => {
      const details = await inTurn(
        chunkPersonIds(personIds, PEOPLE_CANDIDATE_DETAILS_BATCH_SIZE),
        async (batch) =>
          await readQuietly(
            queryClient,
            createCandidateDetailsQueryOptions({
              personIds: batch,
              planId,
              dateKey: dateKey ?? "",
              scheduleHistory: false,
            }),
            signal
          )
      );
      return details
        .flat()
        .flatMap(({ personId, isBlockedForDate }) =>
          isBlockedForDate ? [personId] : []
        );
    },
    enabled: ready,
    // Someone added or removed leaves what is known about everyone else.
    placeholderData: (previous, query) =>
      query?.queryKey[1] === planId && query.queryKey[2] === dateKey
        ? previous
        : undefined,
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
          days: serviceDays(
            times ?? NO_TIMES,
            new Date(dateKey ?? ""),
            orgTimeZone
          ),
          orgTimeZone,
        },
        signal
      ),
    enabled: ready && times !== undefined,
  });

  const blocked = blockouts.data;
  const otherPlans = sameTime.data ?? NO_PLANS;
  const byPersonId = useMemo(
    () =>
      findRosterConflicts(
        { groups, times: times ?? NO_TIMES },
        { blockedPersonIds: new Set(blocked), otherPlans }
      ),
    [blocked, groups, otherPlans, times]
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
