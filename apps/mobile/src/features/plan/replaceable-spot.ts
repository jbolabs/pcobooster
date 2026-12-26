import { usesRoster } from "@pcobooster/planning-center-models/open-seats";
import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

/** A filled spot someone else could take. */
export interface FilledSpot {
  date: Date;
  position: TeamPosition;
  teamName: string;
}

/** A spot as the seat it would be if it were open, to find who could take it. */
export const filledSeat = (
  planId: string,
  position: TeamPosition,
  teamName: string
): OpenRosterSeat => ({
  key: JSON.stringify([planId, position.teamId, position.id]),
  planId,
  teamId: position.teamId,
  teamName,
  positionId: position.id,
  positionName: position.name,
  timePreferenceOptionId: position.timePreferenceOptionId ?? null,
});

/** The spot when its plan is still ahead and its position has a roster to choose from. */
export const replaceableSpot = (
  group: TeamPositionGroup | undefined,
  position: TeamPosition | undefined,
  date: Date | undefined,
  now: Date
): FilledSpot | undefined =>
  group !== undefined &&
  position !== undefined &&
  usesRoster(position) &&
  date !== undefined &&
  date > now
    ? { date, position, teamName: group.teamName }
    : undefined;
