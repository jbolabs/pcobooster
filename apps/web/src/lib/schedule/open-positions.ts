import { openSlotCount } from "@pcobooster/planning-center-models/open-seats";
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
