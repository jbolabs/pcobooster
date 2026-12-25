import { buildPlanMemberPositionId } from "@pcobooster/planning-center-models/custom-position";
import type { SlotRef } from "@pcobooster/planning-center-models/scheduling-notifications";
import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

export interface NewPosition {
  teamId: string;
  teamName: string;
  name: string;
  /** The team's own position, whose people can be suggested. Left out for a name typed in. */
  id?: string;
}

/** Shows a position on the plan, and returns where to pick people for it. */
export type AddPosition = (position: NewPosition) => SlotRef | null;

interface PlanWithPosition {
  groups: TeamPositionGroup[];
  position: TeamPosition;
}

const sameName = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** The plan's teams with this position among them, bringing in its team when it isn't there. */
export const addPosition = (
  groups: readonly TeamPositionGroup[],
  { teamId, teamName, name, id }: NewPosition
): PlanWithPosition => {
  const team = groups.find((group) => group.teamId === teamId) ?? {
    teamId,
    teamName,
    positions: [],
  };
  const existing = team.positions.find((position) =>
    sameName(position.name, name)
  );
  if (existing !== undefined) {
    return { groups: [...groups], position: existing };
  }
  const position: TeamPosition = {
    id: id ?? buildPlanMemberPositionId(teamId, name),
    name: name.trim(),
    teamId,
    teamName: team.teamName,
    source: id === undefined ? "custom" : "team_position",
    neededCount: 0,
  };
  const withPosition: TeamPositionGroup = {
    ...team,
    positions: [...team.positions, position].toSorted((a, b) =>
      a.name.localeCompare(b.name)
    ),
  };
  return {
    position,
    groups: [
      ...groups.filter((group) => group.teamId !== teamId),
      withPosition,
    ].toSorted((a, b) => a.teamName.localeCompare(b.teamName)),
  };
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
  const wanted = search.trim().toLowerCase();
  const matches = (name: string) => name.toLowerCase().includes(wanted);
  return all.flatMap((group) => {
    const current = onPlan.find((entry) => entry.teamId === group.teamId);
    if (teamId === null ? current !== undefined : group.teamId !== teamId) {
      return [];
    }
    const positions = group.positions.filter(
      ({ name }) =>
        (matches(name) || (teamId === null && matches(group.teamName))) &&
        current?.positions.some((position) => sameName(position.name, name)) !==
          true
    );
    return positions.length === 0 ? [] : [{ ...group, positions }];
  });
};
