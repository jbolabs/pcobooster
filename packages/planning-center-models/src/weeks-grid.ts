import { openSlotCount } from "@pcobooster/planning-center-models/open-seats";
import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import {
  countUsuallyOpen,
  isUsuallyLeftOpen,
  usuallyOpenPart,
} from "@pcobooster/planning-center-models/usual-staffing";

export interface WeeksGridRow {
  key: string;
  positionName: string;
  /** The position on each plan, in plan order; null where the plan doesn't use it. */
  cells: (TeamPosition | null)[];
}

export interface WeeksGridTeam {
  teamId: string;
  teamName: string;
  rows: WeeksGridRow[];
}

/**
 * Several plans' positions as rows with one cell per plan. Positions line up by team and name,
 * because the same position can have a different id on each plan.
 */
export const buildWeeksGrid = (
  plans: readonly (readonly TeamPositionGroup[] | undefined)[]
): WeeksGridTeam[] => {
  const teams = new Map<
    string,
    { teamName: string; rows: Map<string, WeeksGridRow> }
  >();
  for (const [planIndex, groups] of plans.entries()) {
    for (const { teamId, teamName, positions } of groups ?? []) {
      const team = teams.get(teamId) ?? {
        teamName,
        rows: new Map<string, WeeksGridRow>(),
      };
      teams.set(teamId, team);
      for (const position of positions) {
        const name = position.name.trim();
        const key = `${teamId}:${name.toLowerCase()}`;
        const row = team.rows.get(key) ?? {
          key,
          positionName: name,
          cells: plans.map(() => null),
        };
        row.cells[planIndex] = position;
        team.rows.set(key, row);
      }
    }
  }
  return [...teams]
    .map(([teamId, { teamName, rows }]) => ({
      teamId,
      teamName,
      rows: [...rows.values()].toSorted((a, b) =>
        a.positionName.localeCompare(b.positionName)
      ),
    }))
    .toSorted((a, b) => a.teamName.localeCompare(b.teamName));
};

export interface SplitWeeksRows {
  rows: WeeksGridRow[];
  usuallyOpenRows: WeeksGridRow[];
  usuallyOpenCount: number;
}

/** Nobody is on it and nothing on it is needed. */
const isIdle = (position: TeamPosition | null): boolean =>
  position === null ||
  isUsuallyLeftOpen(position) ||
  (openSlotCount(position) === 0 &&
    (position.filledPeople ?? []).length === 0 &&
    (position.declinedPeople ?? []).length === 0);

/**
 * Sets the spots usually left open apart: `rows` drops the positions nothing else happens on, and
 * `usuallyOpenRows` holds only those spots, a position that has both on each side.
 */
export const splitUsuallyOpen = (
  rows: readonly WeeksGridRow[]
): SplitWeeksRows => {
  const usuallyOpenRows = rows.flatMap((row) => {
    const cells = row.cells.map((position) =>
      position === null ? null : usuallyOpenPart(position)
    );
    return cells.every((cell) => cell === null) ? [] : [{ ...row, cells }];
  });
  const apart = new Set(usuallyOpenRows.map(({ key }) => key));
  return {
    rows: rows.filter(
      ({ key, cells }) => !(apart.has(key) && cells.every(isIdle))
    ),
    usuallyOpenRows,
    usuallyOpenCount: countUsuallyOpen(
      rows.flatMap(({ cells }) => cells.filter((cell) => cell !== null))
    ),
  };
};

export interface WeekCounts {
  open: number;
  /** People who have not answered yet. */
  pending: number;
}

export const countWeek = (groups: readonly TeamPositionGroup[]): WeekCounts => {
  const counts = { open: 0, pending: 0 };
  for (const { positions } of groups) {
    for (const position of positions) {
      counts.open += openSlotCount(position);
      counts.pending += position.filledPendingCount ?? 0;
    }
  }
  return counts;
};
