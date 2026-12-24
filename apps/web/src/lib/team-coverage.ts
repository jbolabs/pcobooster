import type {
  PeopleDashboardRosterPerson,
  TeamPositions,
} from "@pcobooster/contracts/http/people-schemas";
import { orgCalendarDaysRefMinusItem } from "@pcobooster/planning-center-models/calendar";

import type { PeopleDashboardRow } from "@/lib/people-dashboard";

/** Serving a position this recently means a leader can count on them for it. */
export const ACTIVE_DAYS = 90;

export interface PositionPerson {
  person: PeopleDashboardRosterPerson;
  /** The last org day they served this position in the last 180 days. */
  lastServedOn: string | null;
  /** The org day they were given the position; null when they only served it. */
  assignedOn: string | null;
  /** They served this position in the last `ACTIVE_DAYS`. */
  active: boolean;
}

/**
 * How many people a position can count on: `single` breaks with one absence, `idle` has not been
 * served lately, and `loading` waits for someone's schedule.
 */
export type PositionDepth = "single" | "covered" | "idle" | "loading";

export interface PositionCoverage {
  id: string;
  name: string;
  depth: PositionDepth;
  activeCount: number;
  /** Planning Center fills it from tags, so nobody is assigned by name. */
  filledByTags: boolean;
  /** Active people first, the latest to serve leading; then everyone else assigned. */
  people: PositionPerson[];
}

const DEPTH_ORDER: Record<PositionDepth, number> = {
  single: 0,
  covered: 1,
  loading: 2,
  idle: 3,
};

const positionKey = (name: string) => name.trim().toLowerCase();

const positionDepth = (
  activeCount: number,
  loading: boolean
): PositionDepth => {
  if (loading) {
    return "loading";
  }
  if (activeCount === 0) {
    return "idle";
  }
  return activeCount === 1 ? "single" : "covered";
};

/**
 * Who a team can count on for each position: the people assigned to it, plus anyone who served
 * it lately without being assigned. Positions one absence would leave empty come first.
 */
export const computeTeamCoverage = (
  teamId: string,
  positions: TeamPositions["positions"],
  teamRows: readonly PeopleDashboardRow[],
  todayKey: string
): PositionCoverage[] => {
  // A substitute's schedule can add to any position, so none is settled before every row is.
  const loading = teamRows.some((row) => row.member === null);
  return positions
    .map((position) => {
      const assignedOnById = new Map(
        position.people.map(({ personId, assignedOn }) => [
          personId,
          assignedOn,
        ])
      );
      const people = teamRows
        .flatMap(({ person, member }): PositionPerson[] => {
          const lastServedOn =
            member?.servedPositions.find(
              (served) =>
                served.teamId === teamId &&
                positionKey(served.positionName) === positionKey(position.name)
            )?.lastServedOn ?? null;
          const active =
            lastServedOn !== null &&
            orgCalendarDaysRefMinusItem(lastServedOn, todayKey) <= ACTIVE_DAYS;
          return active || assignedOnById.has(person.id)
            ? [
                {
                  person,
                  lastServedOn,
                  assignedOn: assignedOnById.get(person.id) ?? null,
                  active,
                },
              ]
            : [];
        })
        .toSorted((a, b) =>
          (b.lastServedOn ?? "").localeCompare(a.lastServedOn ?? "")
        );
      const activeCount = people.filter(({ active }) => active).length;
      return {
        id: position.id,
        name: position.name,
        depth: positionDepth(activeCount, loading),
        activeCount,
        filledByTags: position.filledByTags,
        people,
      };
    })
    .toSorted(
      (a, b) =>
        DEPTH_ORDER[a.depth] - DEPTH_ORDER[b.depth] ||
        a.activeCount - b.activeCount
    );
};

/** "2 of 7 positions rest on one person." for the positions served lately. */
export const describeTeamCoverage = (
  coverage: readonly PositionCoverage[]
): string => {
  const served = coverage.filter(({ activeCount }) => activeCount > 0);
  const single = served.filter(({ depth }) => depth === "single").length;
  if (served.length === 0) {
    return "Nobody has served in the last 90 days.";
  }
  if (single === 0) {
    return "Every position served lately has a backup.";
  }
  const positions = served.length === 1 ? "position" : "positions";
  return `${single} of ${served.length} ${positions} ${single === 1 ? "rests" : "rest"} on one person.`;
};
