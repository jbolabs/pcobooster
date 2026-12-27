import {
  readRetryDelay,
  retryTransientReadFailure,
} from "@pcobooster/client/query";
import {
  PAST_ROSTER_STALE_TIME_MS,
  readUsualStaffing,
  USUAL_STAFFING_STALE_TIME_MS,
} from "@pcobooster/client/usual-staffing";
import { mutableArray } from "@pcobooster/contracts/http/schema";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { foldUsuallyOpen } from "@pcobooster/planning-center-models/usual-staffing";
import type { UsualPosition } from "@pcobooster/planning-center-models/usual-staffing";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient, QueryFunctionContext } from "@tanstack/react-query";
import { Schema } from "effect";
import { useCallback, useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { planWindowQueryOptions } from "@/hooks/use-recent-sets";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { currentDate } from "@/lib/clock";
import { hydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import { readAllQuietly } from "@/lib/read-quietly";
import { createSavedAnswerCache } from "@/lib/saved-answer-cache";
import { isUpcoming } from "@/lib/schedule/upcoming";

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

/** One service type's usual staffing, seeded from this browser when it was read lately. */
export const usualStaffingQueryOptions = (
  queryClient: QueryClient,
  id: string,
  orgTimeZone: string
) => {
  const queryKey = queryKeys.usualStaffing(id);
  hydrateQueryFromCache(queryClient, queryKey, () => savedUsual.read(id));
  return {
    queryKey,
    queryFn: async ({
      signal,
    }: QueryFunctionContext): Promise<UsualPosition[] | null> => {
      const usual = await readUsualStaffing(
        { now: currentDate(), orgTimeZone },
        {
          windows: async (windows) =>
            await readAllQuietly(
              queryClient,
              windows.map((window) => planWindowQueryOptions(id, window)),
              signal
            ),
          rosters: async (plans) =>
            await readAllQuietly(
              queryClient,
              plans.map((plan) => ({
                ...createTeamPositionsQueryOptions(
                  id,
                  plan.id,
                  plan.seriesId ?? null
                ),
                staleTime: PAST_ROSTER_STALE_TIME_MS,
              })),
              signal
            ),
        }
      );
      savedUsual.write(id, usual);
      return usual;
    },
    staleTime: USUAL_STAFFING_STALE_TIME_MS,
  };
};

/**
 * What a service type's last few plans had on each position. It loads behind everything on
 * screen and is kept in this browser, so counts settle once rather than on every visit.
 */
export const useUsualStaffing = (
  serviceTypeId: string | null,
  enabled: boolean
) => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const id = serviceTypeId ?? "";
  return useQuery({
    ...usualStaffingQueryOptions(queryClient, id, orgTimeZone),
    enabled: enabled && id !== "",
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
