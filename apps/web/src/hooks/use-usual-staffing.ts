import {
  readRetryDelay,
  retryTransientReadFailure,
} from "@pcobooster/client/query";
import { inTurn } from "@pcobooster/client/quiet-reads";
import { mutableArray } from "@pcobooster/contracts/http/schema";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { setWindows } from "@pcobooster/planning-center-models/recent-sets";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { plansForUsualLength } from "@pcobooster/planning-center-models/usual-length";
import {
  foldUsuallyOpen,
  usualStaffing,
} from "@pcobooster/planning-center-models/usual-staffing";
import type { UsualPosition } from "@pcobooster/planning-center-models/usual-staffing";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Schema } from "effect";
import { useCallback, useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { planWindowQueryOptions } from "@/hooks/use-recent-sets";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { currentDate } from "@/lib/clock";
import { useHydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import { readAllQuietly, readQuietly } from "@/lib/read-quietly";
import { createSavedAnswerCache } from "@/lib/saved-answer-cache";
import { isUpcoming } from "@/lib/schedule/upcoming";

/** What is usual changes with the weeks, not the hours. */
const USUAL_STALE_TIME_MS = 12 * 60 * 60 * 1000;
/** A past roster hardly changes, so one another screen read lately will do. */
const PAST_ROSTER_STALE_TIME_MS = 60 * 60 * 1000;
/** About two months of plans. */
const PAST_WINDOWS = 2;

const savedUsual = createSavedAnswerCache(
  "usual-staffing-v1",
  Schema.NullOr(
    mutableArray(
      Schema.Struct({
        key: Schema.String,
        filled: Schema.Number,
        asked: Schema.Number,
      })
    )
  )
);

/**
 * What a service type's last few plans had on each position. It loads behind everything on
 * screen and is kept in this browser, so counts settle once rather than on every visit.
 */
const useUsualStaffing = (serviceTypeId: string | null, enabled: boolean) => {
  const queryClient = useQueryClient();
  const timeZone = useOrganizationTimeZone();
  const id = serviceTypeId ?? "";
  const queryKey = queryKeys.usualStaffing(id);
  const readSaved = useCallback(() => savedUsual.read(id), [id]);
  useHydrateQueryFromCache(queryKey, readSaved);
  return useQuery({
    queryKey,
    queryFn: async ({ signal }): Promise<UsualPosition[] | null> => {
      const todayKey = formatCalendarDayInTimeZone(currentDate(), timeZone);
      const [, ...past] = setWindows(todayKey, PAST_WINDOWS);
      const plans = await readAllQuietly(
        queryClient,
        past.map((window) => planWindowQueryOptions(id, window)),
        signal
      );
      const rosters = await inTurn(
        plansForUsualLength(plans.flat(), todayKey, timeZone),
        async (plan) =>
          await readQuietly(
            queryClient,
            {
              ...createTeamPositionsQueryOptions(
                id,
                plan.id,
                plan.seriesId ?? null
              ),
              staleTime: PAST_ROSTER_STALE_TIME_MS,
            },
            signal
          )
      );
      const usual = usualStaffing(rosters);
      savedUsual.write(id, usual);
      return usual;
    },
    enabled: enabled && id !== "",
    staleTime: USUAL_STALE_TIME_MS,
    retry: retryTransientReadFailure,
    retryDelay: readRetryDelay,
  });
};

/**
 * Turns coming plans' positions into ones whose open spots are those the church usually fills.
 * Until that is known, or if it can't be read, every spot counts.
 */
export const useFoldUsuallyOpen = (
  serviceTypeId: string | null,
  enabled = true
) => {
  const { data: usual } = useUsualStaffing(serviceTypeId, enabled);
  return useCallback(
    (groups: TeamPositionGroup[]): TeamPositionGroup[] =>
      enabled ? foldUsuallyOpen(groups, usual) : groups,
    [enabled, usual]
  );
};

/** True on a first visit until the usual staffing answers, when open counts may still drop. */
export const useIsCountingOpen = (serviceTypeId: string): boolean =>
  useUsualStaffing(serviceTypeId, true).isLoading;

/** One plan's positions, the same way while it is still ahead; undefined until they load. */
export const useUsualGroups = (
  serviceTypeId: string | null,
  /** The plan's sort instant as an ISO string. */
  dateKey: string | null,
  groups: TeamPositionGroup[] | undefined
): TeamPositionGroup[] | undefined => {
  const fold = useFoldUsuallyOpen(
    serviceTypeId,
    dateKey !== null && isUpcoming(dateKey)
  );
  return useMemo(
    () => (groups === undefined ? undefined : fold(groups)),
    [fold, groups]
  );
};
