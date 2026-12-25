import {
  planControls,
  serviceTypeAbilities,
} from "@pcobooster/planning-center-models/access";
import type { PlanningCenterAccessSnapshot } from "@pcobooster/planning-center-models/access";

export interface RosterAccess {
  /** Can schedule at least one team. */
  readonly canSchedule: boolean;
  readonly canScheduleTeam: (teamId: string) => boolean;
  readonly notice: { readonly title: string; readonly message: string } | null;
}

export const rosterAccess = (
  snapshot: PlanningCenterAccessSnapshot | undefined,
  serviceTypeId: string,
  demo: boolean
): RosterAccess => {
  if (demo) {
    return {
      canSchedule: false,
      canScheduleTeam: () => false,
      notice: {
        title: "Read-only demo",
        message:
          "Explore freely. Scheduling changes are turned off in the demo.",
      },
    };
  }
  if (snapshot === undefined) {
    return { canSchedule: true, canScheduleTeam: () => true, notice: null };
  }
  const abilities = serviceTypeAbilities(snapshot, serviceTypeId);
  const { schedule: canSchedule, canScheduleTeam } = planControls(
    snapshot,
    serviceTypeId
  );
  if (abilities.scheduleAllTeams) {
    return { canSchedule, canScheduleTeam, notice: null };
  }
  return {
    canSchedule,
    canScheduleTeam,
    notice: abilities.scheduleLedTeams
      ? {
          title: "You can schedule only the teams you lead",
          message:
            "Scheduling other teams in this service type needs Editor access in Planning Center.",
        }
      : {
          title: "View only",
          message: `Your Planning Center access here is ${abilities.level ?? "limited"}. Scheduling needs Scheduler (for teams you lead) or Editor.`,
        },
  };
};
