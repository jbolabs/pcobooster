import { usesRoster } from "@pcobooster/planning-center-models/open-seats";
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
