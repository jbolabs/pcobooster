/** The open positions someone could be put in, and which of their teams may be scheduled. */
import { serviceTypeAbilities } from "@pcobooster/planning-center-models/access";
import type { PlanningCenterAccessSnapshot } from "@pcobooster/planning-center-models/access";
import { usesRoster } from "@pcobooster/planning-center-models/open-seats";
import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { allOpenSlots } from "@pcobooster/planning-center-models/usual-staffing";

interface MemberTeam {
  readonly id: string;
  readonly serviceTypeId: string | null;
  readonly personIds: readonly string[];
}

interface RosterPosition {
  readonly id: string;
  readonly people: readonly { readonly personId: string }[];
}

/** Someone's teams that the signed-in person may schedule. */
export const teamsToSchedule = <Team extends MemberTeam>(
  teams: readonly Team[],
  personId: string,
  snapshot: PlanningCenterAccessSnapshot,
  ledTeamIds: ReadonlySet<string>
): (Team & { serviceTypeId: string })[] =>
  teams.flatMap((team) => {
    const { serviceTypeId } = team;
    if (serviceTypeId === null || !team.personIds.includes(personId)) {
      return [];
    }
    const { scheduleAllTeams, scheduleLedTeams } = serviceTypeAbilities(
      snapshot,
      serviceTypeId
    );
    return scheduleAllTeams || (scheduleLedTeams && ledTeamIds.has(team.id))
      ? [{ ...team, serviceTypeId }]
      : [];
  });

/** The ids of the positions someone is on the roster for. */
export const positionIdsOf = (
  positions: readonly RosterPosition[],
  personId: string
): string[] =>
  positions.flatMap(({ id, people }) =>
    people.some((person) => person.personId === personId) ? [id] : []
  );

const needsSomeone = (position: TeamPosition): boolean =>
  allOpenSlots(position) > 0 || (position.declinedPeople ?? []).length > 0;

const isOnPlan = (
  positions: readonly TeamPosition[],
  personId: string
): boolean =>
  positions.some((position) =>
    (position.filledPeople ?? []).some((person) => person.personId === personId)
  );

/** Whether they could have a filled spot: on that position's roster, and not on the plan yet. */
export const canTakeOver = (
  groups: readonly TeamPositionGroup[],
  position: TeamPosition,
  personId: string,
  positionIds: ReadonlySet<string>
): boolean =>
  positionIds.has(position.id) &&
  usesRoster(position) &&
  !isOnPlan(
    groups.flatMap((group) => group.positions),
    personId
  );

/** The open positions on one plan they could take; none once they are on that plan. */
export const openingsFor = (
  groups: readonly TeamPositionGroup[],
  personId: string,
  positionIds: ReadonlySet<string>
): TeamPosition[] => {
  const positions = groups.flatMap((group) => group.positions);
  return isOnPlan(positions, personId)
    ? []
    : positions.filter(
        (position) =>
          positionIds.has(position.id) &&
          usesRoster(position) &&
          needsSomeone(position)
      );
};
