import { matchesSearchText } from "./search-text";
import type { TeamPosition, TeamPositionGroup } from "./types";

export interface NewPosition {
  teamId: string;
  teamName: string;
  name: string;
  /** The team's own position, whose people can be suggested. Left out for a name typed in. */
  id?: string;
}

interface PlanWithPosition {
  groups: TeamPositionGroup[];
  position: TeamPosition;
}

export const samePositionName = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** The id the API gives a position that only the plan's people name. */
export const buildPlanMemberPositionId = (
  teamId: string,
  positionName: string
): string =>
  `plan-member-position:${teamId}:${encodeURIComponent(positionName.trim().toLowerCase())}`;

/** A position as the plan would show it before anyone is on it. */
export const emptyPosition = ({
  id,
  name,
  teamId,
  teamName,
  source,
}: TeamPosition): TeamPosition => ({
  id,
  name,
  teamId,
  teamName,
  source,
  neededCount: 0,
});

/** The plan's teams with this position among them, bringing in its team when it isn't there. */
export const withPosition = (
  groups: readonly TeamPositionGroup[],
  position: TeamPosition,
  teamName: string
): TeamPositionGroup[] => {
  const team = groups.find((group) => group.teamId === position.teamId) ?? {
    teamId: position.teamId,
    teamName,
    positions: [],
  };
  if (team.positions.some(({ id }) => id === position.id)) {
    return [...groups];
  }
  const changed: TeamPositionGroup = {
    ...team,
    positions: [...team.positions, position].toSorted((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true })
    ),
  };
  return [
    ...groups.filter((group) => group.teamId !== position.teamId),
    changed,
  ].toSorted((a, b) => a.teamName.localeCompare(b.teamName));
};

/** Puts a position on the plan, or finds the one its team already has by that name. */
export const addPosition = (
  groups: readonly TeamPositionGroup[],
  { teamId, teamName, name, id }: NewPosition
): PlanWithPosition => {
  const team = groups.find((group) => group.teamId === teamId);
  const position = team?.positions.find((candidate) =>
    samePositionName(candidate.name, name)
  ) ?? {
    id: id ?? buildPlanMemberPositionId(teamId, name),
    name: name.trim(),
    teamId,
    teamName: team?.teamName ?? teamName,
    source: id === undefined ? "custom" : "team_position",
    neededCount: 0,
  };
  return { position, groups: withPosition(groups, position, teamName) };
};

/**
 * The positions to offer: one team's that the plan doesn't have yet, or without a team, those
 * of every team that isn't on the plan. A search matches either name.
 */
export const positionsToAdd = (
  all: readonly TeamPositionGroup[],
  onPlan: readonly TeamPositionGroup[],
  { teamId, search }: { teamId: string | null; search: string }
): TeamPositionGroup[] => {
  const matches = (name: string) => matchesSearchText(search, name);
  return all.flatMap((group) => {
    const current = onPlan.find((entry) => entry.teamId === group.teamId);
    if (teamId === null ? current !== undefined : group.teamId !== teamId) {
      return [];
    }
    const positions = group.positions.filter(
      ({ name }) =>
        (matches(name) || (teamId === null && matches(group.teamName))) &&
        current?.positions.some((position) =>
          samePositionName(position.name, name)
        ) !== true
    );
    return positions.length === 0 ? [] : [{ ...group, positions }];
  });
};
