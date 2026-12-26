import type { Plan } from "@pcobooster/planning-center-models/types";

import { usePlans } from "@/hooks/use-plans";

/** About a quarter: as far ahead as most plans are made. */
const PLANS_OFFERED = 12;

export interface DatedPlan extends Plan {
  readonly sortDate: Date;
}

const isDated = (plan: Plan): plan is DatedPlan => plan.sortDate !== undefined;

/** The open plan with its date, and the coming ones after it. */
export const usePlansAfter = (
  serviceTypeId: string | null,
  planId: string | null
) => {
  const plans = (usePlans(serviceTypeId).data ?? [])
    .filter(isDated)
    .toSorted((a, b) => a.sortDate.getTime() - b.sortDate.getTime());
  const index = plans.findIndex(({ id }) => id === planId);
  return {
    plan: plans[index] ?? null,
    later:
      index === -1 ? [] : plans.slice(index + 1, index + 1 + PLANS_OFFERED),
  };
};
