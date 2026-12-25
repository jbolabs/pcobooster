import { readSameTimePlans } from "@pcobooster/client/same-time-plans";
import type { OtherPlanRoster } from "@pcobooster/planning-center-models/roster-conflicts";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import { createPlansQueryOptions } from "@/hooks/use-plans";
import { loadServiceTypes } from "@/hooks/use-service-types";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { queryKeys } from "@/lib/query-keys";
import { readQuietly } from "@/lib/read-quietly";

const NO_TIMES: readonly PlanTime[] = [];

/** Rosters of the other plans with a service starting when one of this plan's does. */
export const useSameTimePlans = ({
  planId,
  planDate,
  times,
  enabled,
}: {
  planId: string;
  planDate: Date;
  /** Undefined until they load. */
  times: readonly PlanTime[] | undefined;
  enabled: boolean;
}): UseQueryResult<OtherPlanRoster[]> => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  return useQuery({
    queryKey: queryKeys.sameTimePlans(
      planId,
      (times ?? NO_TIMES).map(
        ({ id, timeType, startsAt }) =>
          `${id}:${timeType}:${startsAt.toISOString()}`
      )
    ),
    queryFn: async ({ signal }) =>
      await readSameTimePlans(
        { planId, planDate, times: times ?? NO_TIMES, orgTimeZone },
        {
          serviceTypes: async () => await loadServiceTypes(queryClient),
          plans: async (id) =>
            await readQuietly(queryClient, createPlansQueryOptions(id), signal),
          times: async (id, otherPlanId) =>
            await readQuietly(
              queryClient,
              createPlanTimesQueryOptions(id, otherPlanId),
              signal
            ),
          groups: async (id, plan) =>
            await readQuietly(
              queryClient,
              createTeamPositionsQueryOptions(
                id,
                plan.id,
                plan.seriesId ?? null
              ),
              signal
            ),
        }
      ),
    enabled: enabled && times !== undefined,
  });
};
