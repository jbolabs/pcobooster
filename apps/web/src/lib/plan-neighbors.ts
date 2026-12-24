import type { Plan } from "@pcobooster/planning-center-models/types";

import type { PageTarget } from "@/lib/page-target";
import type { DashboardView } from "@/lib/schedule-navigation";

export type PlanDirection = "previous" | "next";

export interface PlanNeighbors {
  serviceTypeId: string;
  serviceTypeName: string;
  planId: string;
  view: DashboardView;
  /** Listed plans on each side, nearest first; short where the loaded list ends. */
  previousPlans: readonly Plan[];
  nextPlans: readonly Plan[];
}

export const planTarget = (serviceTypeId: string, plan: Plan): PageTarget => ({
  page: "plan",
  serviceTypeId,
  planId: plan.id,
  seriesId: plan.seriesId ?? null,
});

export const listedPlansOn = (
  neighbors: PlanNeighbors,
  direction: PlanDirection
) => (direction === "previous" ? neighbors.previousPlans : neighbors.nextPlans);
