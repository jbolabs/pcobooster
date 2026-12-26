/** Open spots counted the way a church fills them, read behind everything on screen. */
import {
  readRetryDelay,
  retryTransientReadFailure,
} from "@pcobooster/client/query";
import { createQuietReads } from "@pcobooster/client/quiet-reads";
import {
  PAST_ROSTER_STALE_TIME_MS,
  readUsualStaffing,
  USUAL_STAFFING_STALE_TIME_MS,
} from "@pcobooster/client/usual-staffing";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { foldUsuallyOpen } from "@pcobooster/planning-center-models/usual-staffing";
import type { UsualPosition } from "@pcobooster/planning-center-models/usual-staffing";
import { queryOptions, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { useProductClient } from "../../app-shell/queries";
import type { ProductClientContextValue } from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { planReads } from "./reads";

export const usualStaffingKey = (scope: string, serviceTypeId: string) =>
  [scope, "plan.usualStaffing", serviceTypeId] as const;

/** What a service type's last few plans had on each position; null when they say too little. */
export const usualStaffingQuery = (
  context: ProductClientContextValue,
  cache: QueryClient,
  serviceTypeId: string,
  { now, orgTimeZone }: { readonly now: Date; readonly orgTimeZone: string }
) =>
  queryOptions({
    queryKey: usualStaffingKey(context.scope, serviceTypeId),
    queryFn: async ({ signal }): Promise<UsualPosition[] | null> => {
      const { readAllQuietly } = createQuietReads(context.scheduler);
      return await readUsualStaffing(
        { now, orgTimeZone },
        {
          windows: async (windows) =>
            await readAllQuietly(
              cache,
              windows.map((window) =>
                planReads.window(context, serviceTypeId, window)
              ),
              signal
            ),
          rosters: async (plans) =>
            await readAllQuietly(
              cache,
              plans.map((plan) => ({
                ...planReads.groups(context, {
                  serviceTypeId,
                  planId: plan.id,
                  seriesId: plan.seriesId ?? undefined,
                }),
                staleTime: PAST_ROSTER_STALE_TIME_MS,
              })),
              signal
            ),
        }
      );
    },
    staleTime: USUAL_STAFFING_STALE_TIME_MS,
    retry: retryTransientReadFailure,
    retryDelay: readRetryDelay,
  });

export interface UsualGroups {
  /** An upcoming plan's positions, with the spots usually left open set apart. */
  readonly groups: TeamPositionGroup[] | undefined;
  /** On a first visit the open counts may still drop. */
  readonly isCounting: boolean;
}

/** Until what is usual is known, or if it can't be read, every spot counts. */
export const useUsualGroups = (
  serviceTypeId: string,
  date: Date | undefined,
  groups: TeamPositionGroup[] | undefined
): UsualGroups => {
  const context = useProductClient();
  const cache = useQueryClient();
  const orgTimeZone = useOrgTimeZone();
  const now = useClock().now();
  const isUpcoming = date !== undefined && date.getTime() > now.getTime();
  const { data: usual, isLoading } = useVisibleQuery({
    ...usualStaffingQuery(context, cache, serviceTypeId, { now, orgTimeZone }),
    enabled: isUpcoming,
  });
  const folded = useMemo(
    () =>
      groups === undefined || !isUpcoming
        ? groups
        : foldUsuallyOpen(groups, usual),
    [groups, isUpcoming, usual]
  );
  return { groups: folded, isCounting: isLoading };
};
