import { usesRoster } from "@pcobooster/planning-center-models/open-seats";
import { isWithinWeek } from "@pcobooster/planning-center-models/soon";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";

/** Whether a plan's date, as an ISO instant, is still ahead. */
export const isUpcoming = (dateKey: string): boolean =>
  new Date(dateKey).getTime() > Date.now();

/** Whether a plan is in the next seven days, so what it still needs is pressing. */
export const isSoon = (dateKey: string): boolean =>
  isWithinWeek(new Date(dateKey), new Date());

/** Whether a filled spot can go to someone else: the plan is ahead and the position has a roster. */
export const canReplaceOn = ({
  dateKey,
  position,
}: {
  dateKey: string;
  position: TeamPosition;
}): boolean => usesRoster(position) && isUpcoming(dateKey);
