import type { PlanView } from "@pcobooster/planning-center-models/plan-overview";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { usePlanRoute } from "@/hooks/use-plan-route";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { planViewEnabled } from "@/lib/app-routes";
import { featuresQueryOptions } from "@/lib/features";

/**
 * The views this visitor can open, in the given order. Flagged-off views drop out, and so does
 * Assign for someone who can’t schedule anyone.
 */
export const useEnabledPlanViews = (
  views: readonly PlanView[]
): readonly PlanView[] => {
  const { data } = useQuery(featuresQueryOptions);
  const planRoute = usePlanRoute();
  const { schedule } = usePlanControls(planRoute?.serviceTypeId ?? null);
  return useMemo(
    () =>
      views.filter(
        (view) => planViewEnabled(view, data) && (schedule || view !== "assign")
      ),
    [views, data, schedule]
  );
};
