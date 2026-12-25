import type {
  FilledPositionPerson,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

export interface TimeAssignmentValue {
  teamIds: string[];
  positionIds: string[];
  neededPositionIds: string[];
  planPersonIds: string[];
}

interface PositionOption {
  id: string;
  name: string;
  teamName: string;
  teamId: string;
  source: "team_position" | "needed_position" | "plan_member" | "custom";
  neededPositionId?: string;
  filledPeople: FilledPositionPerson[];
}

export const buildPositionOptions = (
  groups: TeamPositionGroup[]
): PositionOption[] =>
  groups.flatMap((group) =>
    group.positions.map((position) => ({
      id: position.id,
      name: position.name,
      teamName: group.teamName,
      teamId: group.teamId,
      source: position.source ?? "team_position",
      neededPositionId: position.neededPositionId,
      filledPeople: position.filledPeople ?? [],
    }))
  );

const formatCount = (count: number, singular: string, plural: string): string =>
  `${count} ${count === 1 ? singular : plural}`;

export const buildMemberRows = (positions: PositionOption[]) =>
  positions.flatMap((position) =>
    position.filledPeople.map((person) => ({
      ...person,
      positionName: position.name,
      teamName: position.teamName,
    }))
  );

/** Who a time is for, in a few words; null when no one in particular was chosen. */
export const timeAssignmentLabel = (
  groups: TeamPositionGroup[],
  value: TimeAssignmentValue
): string | null => {
  const positions = buildPositionOptions(groups);
  const memberRows = buildMemberRows(positions);
  const positionCount =
    value.positionIds.length + value.neededPositionIds.length;
  const count =
    value.teamIds.length + positionCount + value.planPersonIds.length;
  if (count === 0) {
    return null;
  }
  if (
    value.teamIds.length === groups.length &&
    groups.length > 0 &&
    positionCount === 0 &&
    value.planPersonIds.length === 0
  ) {
    return "All teams";
  }

  const firstTeam = groups.find(
    (group) => group.teamId === value.teamIds[0]
  )?.teamName;
  const firstPosition = positions.find(
    (position) => position.id === value.positionIds[0]
  )?.name;
  const firstNeeded = positions.find(
    (position) => position.neededPositionId === value.neededPositionIds[0]
  )?.name;
  const firstPerson = memberRows.find(
    (person) => person.planPersonId === value.planPersonIds[0]
  )?.name;
  const first = firstTeam ?? firstPosition ?? firstNeeded ?? firstPerson;
  if (count === 1 && first !== undefined && first !== "") {
    return first;
  }
  return [
    value.teamIds.length > 0
      ? formatCount(value.teamIds.length, "team", "teams")
      : null,
    positionCount > 0
      ? formatCount(positionCount, "position", "positions")
      : null,
    value.planPersonIds.length > 0
      ? formatCount(value.planPersonIds.length, "person", "people")
      : null,
  ]
    .filter(Boolean)
    .join(", ");
};
