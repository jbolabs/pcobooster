import type {
  EnabledFeatures,
  FeatureFlagName,
} from "@pcobooster/contracts/features";
import type {
  AppFeature,
  FeatureAccess,
  ServiceTypeAbilities,
} from "@pcobooster/planning-center-models/access";

import type { DashboardView } from "@/lib/schedule-navigation";

/** The flag each flagged feature sits behind; the others are always in the product. */
const featureFlagOf: Readonly<Partial<Record<AppFeature, FeatureFlagName>>> = {
  peopleDashboard: "people",
  songs: "chordCharts",
};

/**
 * Leaves out features this visitor's flags hide, so the review never mentions them. Until the
 * flags answer, every flagged feature counts as hidden.
 */
export const visibleFeatureAccess = (
  features: readonly FeatureAccess[],
  enabled?: EnabledFeatures
): FeatureAccess[] =>
  features.filter((entry) => {
    const flag = featureFlagOf[entry.feature];
    return flag === undefined || enabled?.[flag] === true;
  });

/** What the person can't change on this plan view, in a few words; null when nothing is held back. */
export const planAccessLabel = (
  view: DashboardView,
  { scheduleAllTeams, scheduleLedTeams, editPlans }: ServiceTypeAbilities
): string | null => {
  if (view === "assign" || view === "lineup") {
    if (scheduleAllTeams) {
      return null;
    }
    return scheduleLedTeams
      ? "You can schedule only the teams you lead"
      : "View only";
  }
  if (editPlans || (view !== "plan" && view !== "times")) {
    return null;
  }
  return view === "times" && scheduleLedTeams
    ? "Service times need Editor access"
    : "View only";
};
