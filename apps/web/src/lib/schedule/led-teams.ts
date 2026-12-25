import type { PeopleDashboardRoster } from "@pcobooster/contracts/http/people-schemas";
import type { ServiceType } from "@pcobooster/planning-center-models/types";

export interface LedTeamsInServiceType {
  readonly serviceType: ServiceType;
  readonly teamIds: ReadonlySet<string>;
}

/** The teams a person leads under the service type each belongs to, in the church's order. */
export const ledTeamsByServiceType = (
  { teams, ledTeamIds }: Pick<PeopleDashboardRoster, "ledTeamIds" | "teams">,
  serviceTypes: readonly ServiceType[]
): LedTeamsInServiceType[] => {
  const led = new Set(ledTeamIds);
  return serviceTypes.flatMap((serviceType) => {
    const teamIds = new Set(
      teams.flatMap(({ id, serviceTypeId }) =>
        serviceTypeId === serviceType.id && led.has(id) ? [id] : []
      )
    );
    return teamIds.size === 0 ? [] : [{ serviceType, teamIds }];
  });
};
