import { usesRoster } from "@pcobooster/planning-center-models/open-seats";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";

/** Whether a plan's date, as an ISO instant, is still ahead. */
export const isUpcoming = (dateKey: string): boolean =>
  new Date(dateKey).getTime() > Date.now();

const SOON_MS = 7 * 24 * 60 * 60 * 1000;

/** Whether a plan is in the next seven days, so what it still needs is pressing. */
export const isSoon = (dateKey: string): boolean =>
  isUpcoming(dateKey) && new Date(dateKey).getTime() - Date.now() <= SOON_MS;

/** Whether a filled spot can go to someone else: the plan is ahead and the position has a roster. */
export const canReplaceOn = ({
  dateKey,
  position,
}: {
  dateKey: string;
  position: TeamPosition;
}): boolean => usesRoster(position) && isUpcoming(dateKey);
