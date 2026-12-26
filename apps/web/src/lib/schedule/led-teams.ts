import type { PeopleDashboardRoster } from "@pcobooster/contracts/http/people-schemas";
import type {
  ServiceType,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

interface PlannedWeek {
  /** Undefined until its positions load. */
  readonly groups:
    | readonly Pick<TeamPositionGroup, "positions" | "teamId">[]
    | undefined;
  /** False while `groups` is a saved copy. */
  readonly current: boolean;
}

/** Whether these teams have no positions on any of the weeks; false until every week is known. */
export const hasNothingPlanned = (
  weeks: readonly PlannedWeek[],
  teamIds: ReadonlySet<string>
): boolean =>
  weeks.every(
    ({ groups, current }) =>
      current &&
      groups?.every(
        ({ teamId, positions }) =>
          !teamIds.has(teamId) || positions.length === 0
      ) === true
  );

export interface LedTeamsInServiceType {
  readonly serviceType: ServiceType;
  readonly teamIds: ReadonlySet<string>;
}

/** The teams a person leads under the service type each belongs to, in the church's order. */
export const ledTeamsByServiceType = (
  ledTeams: PeopleDashboardRoster["ledTeams"],
  serviceTypes: readonly ServiceType[]
): LedTeamsInServiceType[] =>
  serviceTypes.flatMap((serviceType) => {
    const teamIds = new Set(
      ledTeams.flatMap(({ id, serviceTypeId }) =>
        serviceTypeId === serviceType.id ? [id] : []
      )
    );
    return teamIds.size === 0 ? [] : [{ serviceType, teamIds }];
  });
