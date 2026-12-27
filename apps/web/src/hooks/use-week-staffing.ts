import { readRetryDelay } from "@pcobooster/client/query";
import { retryHeldBackRead } from "@pcobooster/client/quiet-reads";
import { planControls } from "@pcobooster/planning-center-models/access";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import { foldUsuallyOpen } from "@pcobooster/planning-center-models/usual-staffing";
import {
  staffingNeed,
  weekPlans,
} from "@pcobooster/planning-center-models/week-staffing";
import type { StaffingNeed } from "@pcobooster/planning-center-models/week-staffing";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanningCenterAccess } from "@/hooks/use-planning-center-access";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { usualStaffingQueryOptions } from "@/hooks/use-usual-staffing";
import { currentDate } from "@/lib/clock";
import { queryKeys } from "@/lib/query-keys";
import { readQuietly } from "@/lib/read-quietly";

/** One plan's need. Its roster and the usual staffing are the ones the plan's own pages read. */
const planNeedQueryOptions = (
  queryClient: QueryClient,
  { serviceTypeId, planId, seriesId }: ServicePlanRow,
  orgTimeZone: string
) => ({
  queryKey: queryKeys.staffingNeed(serviceTypeId, planId),
  queryFn: async ({
    signal,
  }: {
    signal: AbortSignal;
  }): Promise<StaffingNeed | null> => {
    const groups = await readQuietly(
      queryClient,
      createTeamPositionsQueryOptions(serviceTypeId, planId, seriesId),
      signal
    );
    const need = staffingNeed(groups);
    // Only open spots depend on what is usual, so only they are worth reading it for.
    if (need?.kind !== "open") {
      return need;
    }
    const usual = await queryClient.query(
      usualStaffingQueryOptions(queryClient, serviceTypeId, orgTimeZone)
    );
    return staffingNeed(foldUsuallyOpen(groups, usual));
  },
  // Both reads keep their own answers, so coming back only counts again.
  staleTime: 0,
  retry: retryHeldBackRead,
  retryDelay: readRetryDelay,
});

/**
 * What the coming week's plans still need, by plan id, for someone who can schedule them. It
 * loads behind everything on screen, so the list never waits for it.
 */
export const useWeekStaffing = (
  rows: readonly ServicePlanRow[],
  enabled: boolean
): ReadonlyMap<string, StaffingNeed> => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const { snapshot, demo } = usePlanningCenterAccess();
  const today = formatCalendarDayInTimeZone(currentDate(), orgTimeZone);
  const plans = enabled
    ? weekPlans(rows, orgTimeZone, today).filter(
        ({ serviceTypeId }) =>
          demo ||
          (snapshot !== null && planControls(snapshot, serviceTypeId).schedule)
      )
    : [];
  return useQueries({
    queries: plans.map((plan) =>
      planNeedQueryOptions(queryClient, plan, orgTimeZone)
    ),
    combine: (results) =>
      new Map(
        results.flatMap(({ data }, index) => {
          const plan = plans[index];
          return plan === undefined || data === undefined || data === null
            ? []
            : [[plan.planId, data] as const];
        })
      ),
  });
};
