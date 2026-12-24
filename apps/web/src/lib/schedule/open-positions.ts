import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { EarlierPerson } from "@pcobooster/planning-center-models/lineup-suggestions";
import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

export interface OpenPositionRef {
  teamId: string;
  teamName: string;
  positionId: string;
  positionName: string;
  source?: TeamPosition["source"];
}

/** Open slots Planning Center still needs someone for on this position. */
export const openSlotCount = (position: TeamPosition): number =>
  position.neededCount ?? 0;

/** Open slots left to show once each decline still to cover shows its own. */
export const openBeyondDeclines = (position: TeamPosition): number =>
  Math.max(0, openSlotCount(position) - (position.declinedPeople?.length ?? 0));

const toRef = (
  group: TeamPositionGroup,
  position: TeamPosition
): OpenPositionRef => ({
  teamId: group.teamId,
  teamName: group.teamName,
  positionId: position.id,
  positionName: position.name,
  source: position.source,
});

/** The first position in list order, filled or not. */
export const findFirstPosition = (
  groups: readonly TeamPositionGroup[]
): OpenPositionRef | null => {
  for (const group of groups) {
    const [position] = group.positions;
    if (position !== undefined) {
      return toRef(group, position);
    }
  }
  return null;
};

/**
 * The next position, in list order after `current`, that still has open slots, wrapping
 * past the end; the first open position when nothing is selected. Null when every other
 * position is filled.
 */
export const findNextOpenPosition = (
  groups: readonly TeamPositionGroup[],
  current: { teamId: string; positionId: string } | null
): OpenPositionRef | null => {
  const ordered = groups.flatMap((group) =>
    group.positions.map((position) => ({ group, position }))
  );
  const currentIndex =
    current === null
      ? -1
      : ordered.findIndex(
          ({ group, position }) =>
            group.teamId === current.teamId &&
            position.id === current.positionId
        );
  for (let step = 1; step <= ordered.length; step += 1) {
    const index = (currentIndex + step) % ordered.length;
    const entry = ordered.at(index);
    if (entry === undefined || index === currentIndex) {
      continue;
    }
    if (openSlotCount(entry.position) > 0) {
      return toRef(entry.group, entry.position);
    }
  }
  return null;
};

/** One open slot on a position that has a roster to suggest people from. */
export interface OpenRosterSeat {
  /** Unique across plans. */
  key: string;
  planId: string;
  teamId: string;
  teamName: string;
  positionId: string;
  positionName: string;
  timePreferenceOptionId: string | null;
}

const usesRoster = ({ source }: TeamPosition): boolean =>
  source === undefined || source === "team_position";

const toSeat = (
  planId: string,
  { teamId, teamName }: TeamPositionGroup,
  position: TeamPosition,
  index: number
): OpenRosterSeat => ({
  key: `${planId}:${teamId}:${position.id}:${index}`,
  planId,
  teamId,
  teamName,
  positionId: position.id,
  positionName: position.name,
  timePreferenceOptionId: position.timePreferenceOptionId ?? null,
});

/** Every open slot in list order, once per person still needed. */
export const openRosterSeats = (
  planId: string,
  groups: readonly TeamPositionGroup[]
): OpenRosterSeat[] =>
  groups.flatMap((group) =>
    group.positions.flatMap((position) =>
      usesRoster(position)
        ? Array.from({ length: openSlotCount(position) }, (_, index) =>
            toSeat(planId, group, position, index)
          )
        : []
    )
  );

/** A seat on `planId` for each person on another plan's team, declined people left out, and who had it. */
export const filledRosterSeats = (
  planId: string,
  groups: readonly TeamPositionGroup[]
): { seat: OpenRosterSeat; person: EarlierPerson | null }[] =>
  groups.flatMap((group) =>
    group.positions.flatMap((position) =>
      usesRoster(position)
        ? (position.filledPeople ?? []).map(({ personId, name }, index) => ({
            seat: toSeat(planId, group, position, index),
            person: isNonEmptyString(personId) ? { id: personId, name } : null,
          }))
        : []
    )
  );
