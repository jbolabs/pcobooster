import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type {
  EarlierTeam,
  SuggestedLineup,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import { choosePlanSeat } from "@pcobooster/planning-center-models/second-seats";
import type {
  Plan,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import {
  repeatWeeks,
  suggestWeeks,
  weeksChoices,
} from "@pcobooster/planning-center-models/weeks-lineup";
import type { PlanSeats } from "@pcobooster/planning-center-models/weeks-lineup";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import type { LineupPick } from "@/hooks/use-fill-lineup";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlans } from "@/hooks/use-plans";
import {
  loadScoredCandidates,
  toPlanDateKey,
} from "@/hooks/use-position-candidates";
import { planWindowQueryOptions } from "@/hooks/use-recent-sets";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { useFoldUsuallyOpen } from "@/hooks/use-usual-staffing";
import { currentDate } from "@/lib/clock";
import { savedTeamPositions } from "@/lib/plan-cache";
import { hydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import {
  CATALOG_DAYS_AHEAD,
  MONTH_DAYS,
  needsAnotherMonth,
  weeksPagePlans,
} from "@/lib/schedule/weeks-page-plans";

export interface WeekPlan {
  plan: Plan;
  /** The plan's sort instant as an ISO string. */
  dateKey: string;
  /** Undefined until its positions load. Spots usually left open are set apart. */
  groups: TeamPositionGroup[] | undefined;
  /** Its positions didn't load, so nothing is on its way. */
  failed: boolean;
  /** False while `groups` is this browser's saved copy, which may show filled seats as open. */
  current: boolean;
}

interface PlanAhead {
  readonly plan: Plan;
  readonly dateKey: string;
  /** The org `YYYY-MM-DD` it is on. */
  readonly day: string;
}

interface PlansAhead {
  readonly plans: readonly PlanAhead[];
  /** How many months past the catalog to read. */
  readonly wanted: number;
}

/** The plans with those of each later month read so far. */
const addMonths = (
  catalog: readonly PlanAhead[],
  from: string | undefined,
  readMonth: (index: number) => PlanAhead[] | undefined
): PlansAhead => {
  const plans = [...catalog];
  const counts: number[] = [];
  while (needsAnotherMonth(plans, from, counts)) {
    const month = readMonth(counts.length);
    if (month === undefined) {
      return { plans, wanted: counts.length + 1 };
    }
    counts.push(month.length);
    plans.push(...month);
  }
  return { plans, wanted: counts.length };
};

const DAYS_PAST_CATALOG = CATALOG_DAYS_AHEAD + 1;

/**
 * Every plan with a date from now on, read a month at a time as far as the weeks from `from`
 * need. Without `furtherAhead`, only what the catalog has.
 */
const usePlansAhead = (
  serviceTypeId: string,
  { from, furtherAhead }: { from: string | undefined; furtherAhead: boolean }
) => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const plansQuery = usePlans(serviceTypeId);
  // Fixed for the visit, so a plan starting now does not drop out from under a review.
  const openedAt = useMemo(() => currentDate(), []);
  const today = formatCalendarDayInTimeZone(openedAt, orgTimeZone);
  const monthQuery = (index: number) =>
    planWindowQueryOptions(serviceTypeId, {
      startDay: addCalendarDaysToDayKey(
        today,
        DAYS_PAST_CATALOG + index * MONTH_DAYS
      ),
      days: "30",
    });
  const datePlans = (list: readonly Plan[]): PlanAhead[] =>
    list
      .flatMap((plan) => {
        const dateKey = toPlanDateKey(plan.sortDate ?? null);
        return dateKey === null || new Date(dateKey) < openedAt
          ? []
          : [
              {
                plan,
                dateKey,
                day: formatCalendarDayInTimeZone(
                  new Date(dateKey),
                  orgTimeZone
                ),
              },
            ];
      })
      .toSorted((a, b) => a.dateKey.localeCompare(b.dateKey));

  const { plans, wanted } =
    furtherAhead && plansQuery.data !== undefined
      ? addMonths(datePlans(plansQuery.data), from, (index) => {
          const month = queryClient.getQueryData<Plan[]>(
            monthQuery(index).queryKey
          );
          return month === undefined ? undefined : datePlans(month);
        })
      : { plans: datePlans(plansQuery.data ?? []), wanted: 0 };
  const months = useQueries({
    queries: Array.from({ length: wanted }, (_, index) => monthQuery(index)),
  });
  return { plansQuery, plans, months };
};

/**
 * Six of a service type's plans, the next ones or the ones from the day `from`, each with its
 * positions as they load.
 */
export const useWeeks = (
  serviceTypeId: string,
  /** For stepping past the plans the catalog has. */
  ahead?: { from: string | undefined }
) => {
  const queryClient = useQueryClient();
  const { plansQuery, plans, months } = usePlansAhead(serviceTypeId, {
    from: ahead?.from,
    furtherAhead: ahead !== undefined,
  });
  const isReadingOn = months.some(({ isPending }) => isPending);
  const { shown, earlier, later } = weeksPagePlans(plans, ahead?.from);
  // Until the day asked for is reached, the last plans known aren't the ones to show.
  const upcoming =
    isReadingOn && plans.every(({ day }) => day < (ahead?.from ?? ""))
      ? []
      : shown;
  const positionQueries = useQueries({
    queries: upcoming.map(({ plan }) => {
      const options = createTeamPositionsQueryOptions(
        serviceTypeId,
        plan.id,
        plan.seriesId ?? null
      );
      hydrateQueryFromCache(queryClient, options.queryKey, () =>
        savedTeamPositions.read(serviceTypeId, plan.id)
      );
      return options;
    }),
  });
  const fold = useFoldUsuallyOpen(serviceTypeId);
  const weeks = upcoming.map(({ plan, dateKey }, index): WeekPlan => {
    const groups = positionQueries[index]?.data;
    return {
      plan,
      dateKey,
      groups: groups === undefined ? undefined : fold(groups),
      failed: positionQueries[index]?.isLoadingError ?? false,
      // A saved roster reads as last updated at time zero.
      current: (positionQueries[index]?.dataUpdatedAt ?? 0) > 0,
    };
  });
  const reads = [...months, ...positionQueries];
  const failed = reads.find(({ isError }) => isError);
  return {
    weeks,
    earlier,
    later,
    /** Whether the plans themselves are still on their way. */
    isPending: plansQuery.isPending || (weeks.length === 0 && isReadingOn),
    plansQuery,
    error: failed?.error ?? null,
    isRetrying: reads.some(({ isError, isFetching }) => isError && isFetching),
    retryFailed: () => {
      for (const query of reads) {
        if (query.isError) {
          void query.refetch();
        }
      }
    },
  };
};

export interface ReviewWeek {
  planId: string;
  dateKey: string;
  seats: readonly OpenRosterSeat[];
}

/**
 * The first week goes alone, so the people it checks come from the server's cache for the rest,
 * which load together. The first and last weeks' history covers every week between them.
 */
const loadWeeksSeats = async (
  queryClient: QueryClient,
  serviceTypeId: string,
  weeks: readonly ReviewWeek[]
): Promise<PlanSeats[]> => {
  const [first, ...later] = weeks;
  if (first === undefined) {
    return [];
  }
  const historyDateKeys = [
    ...new Set([first.dateKey, weeks.at(-1)?.dateKey ?? first.dateKey]),
  ];
  const loadWeek = async ({
    planId,
    dateKey,
    seats,
  }: ReviewWeek): Promise<PlanSeats> => {
    const people = await loadScoredCandidates(
      queryClient,
      seats.map(({ teamId, positionId, timePreferenceOptionId }) => ({
        serviceTypeId,
        teamId,
        positionId,
        planId,
        dateKey,
        timePreferenceOptionId,
      })),
      historyDateKeys
    );
    return {
      planId,
      date: new Date(dateKey),
      seats: seats.map((seat, index) => ({
        ...seat,
        people: people[index] ?? [],
        slotTimePreferenceOptionId: seat.timePreferenceOptionId,
      })),
    };
  };
  const firstPlan = await loadWeek(first);
  return [firstPlan, ...(await Promise.all(later.map(loadWeek)))];
};

const NO_LINEUP: SuggestedLineup = new Map();
const NO_PLANS: PlanSeats[] = [];

/**
 * Suggests people for open seats across weeks, and keeps changes made to them. With an earlier
 * team, everyone on it comes back to their own seat where they can.
 */
export const useWeeksReview = (
  serviceTypeId: string,
  weeks: readonly ReviewWeek[],
  earlierTeam: EarlierTeam | null
) => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const query = useQuery({
    queryKey: queryKeys.lineupCandidates(
      weeks.flatMap(({ seats }) => seats.map(({ key }) => key))
    ),
    queryFn: async () =>
      await loadWeeksSeats(queryClient, serviceTypeId, weeks),
    enabled: weeks.length > 0,
    // Its parts are cached and kept current by schedule writes; the combined list is not.
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const plans = query.data ?? NO_PLANS;
  const suggested = useMemo(
    () =>
      earlierTeam === null
        ? suggestWeeks(plans, orgTimeZone)
        : repeatWeeks(plans, earlierTeam, orgTimeZone),
    [earlierTeam, orgTimeZone, plans]
  );
  const [edited, setEdited] = useState<SuggestedLineup>(NO_LINEUP);
  const lineup = edited.size === 0 ? suggested : edited;
  const choices = useMemo(
    () => weeksChoices(plans, lineup, orgTimeZone),
    [lineup, orgTimeZone, plans]
  );
  const picks = new Map<string, LineupPick>();
  for (const { seats } of weeks) {
    for (const seat of seats) {
      const personId = lineup.get(seat.key);
      const person = choices.get(seat.key)?.find(({ id }) => id === personId);
      if (person !== undefined) {
        picks.set(seat.key, { seat, person });
      }
    }
  }
  return {
    query,
    choices,
    picks,
    earlierTeam,
    /** Drops the changes, for starting another review. */
    reset: () => {
      setEdited(NO_LINEUP);
    },
    /** Changes one seat; only seats on the same plan can be affected. */
    choose: (seat: OpenRosterSeat, personId: string | null) => {
      const seats =
        weeks.find(({ planId }) => planId === seat.planId)?.seats ?? [];
      const planKeys = new Set(seats.map(({ key }) => key));
      const planLineup = new Map(
        [...lineup].filter(([key]) => planKeys.has(key))
      );
      setEdited(
        new Map([
          ...lineup,
          ...choosePlanSeat(planLineup, choices, seats, seat.key, personId),
        ])
      );
    },
  };
};
