import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { useQueries } from "@tanstack/react-query";

import { useServiceTypes } from "@/hooks/use-service-types";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { useUpcomingPlans } from "@/hooks/use-upcoming-plans";
import { isWaiting } from "@/lib/is-waiting";
import { readFailureOf } from "@/lib/load-failure";
import { spotsOf } from "@/lib/person-services";
import type { LeftSpot, PersonService } from "@/lib/person-services";

const NO_SERVICE_TYPES: ServiceType[] = [];

export interface SpotRow extends LeftSpot {
  readonly key: string;
  readonly plan: ServicePlanRow;
}

/** The spots someone leaves on these services, by plan date. */
export const useLeftSpots = (
  personId: string,
  services: readonly Pick<PersonService, "planId" | "serviceTypeId">[],
  now: Date
) => {
  const { data: serviceTypes = NO_SERVICE_TYPES } = useServiceTypes();
  const serviceTypeIds = new Set(
    services.map(({ serviceTypeId }) => serviceTypeId)
  );
  const planIds = new Set(services.map(({ planId }) => planId));
  const upcoming = useUpcomingPlans(
    serviceTypes.filter(({ id }) => serviceTypeIds.has(id)),
    { enabled: true, now }
  );
  const plans = upcoming.plans.filter(({ planId }) => planIds.has(planId));
  const rosters = useQueries({
    queries: plans.map(({ serviceTypeId, planId, seriesId }) =>
      createTeamPositionsQueryOptions(serviceTypeId, planId, seriesId)
    ),
  });
  return {
    /** Whether someone has the spot now, by its key. */
    isOn: (key: string, otherPersonId: string): boolean =>
      plans.some((plan, index) =>
        (rosters[index]?.data ?? [])
          .flatMap(({ positions }) => positions)
          .some(
            ({ id, filledPeople = [] }) =>
              `${plan.planId}:${id}` === key &&
              filledPeople.some((filled) => filled.personId === otherPersonId)
          )
      ),
    rows: plans.flatMap((plan, index): SpotRow[] =>
      spotsOf(rosters[index]?.data ?? [], personId).map((spot) => ({
        ...spot,
        key: `${plan.planId}:${spot.position.id}`,
        plan,
      }))
    ),
    loading: upcoming.loading || rosters.some(isWaiting),
    failure: upcoming.failure ?? readFailureOf(rosters),
  };
};
