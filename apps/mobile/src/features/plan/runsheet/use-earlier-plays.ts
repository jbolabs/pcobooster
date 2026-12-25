/** When a coming plan's songs were sung before it, read behind everything on screen. */
import { earlierPlaysOf } from "@pcobooster/planning-center-models/earlier-plays";
import type { EarlierPlays } from "@pcobooster/planning-center-models/earlier-plays";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { useClock, useOrgTimeZone } from "../../../lib/environment";
import { useSongHistories } from "./use-song-histories";

/** Undefined for a past plan, and for someone who can't change it. */
export const useEarlierPlays = (
  items: readonly PlanItem[],
  planDate: Date | null,
  canEdit: boolean
): EarlierPlays | undefined => {
  const timeZone = useOrgTimeZone();
  const now = useClock().now();
  const isWanted =
    canEdit && planDate !== null && planDate.getTime() > now.getTime();
  const histories = useSongHistories(
    isWanted
      ? items.flatMap(({ song }) => (song === null ? [] : [song.id]))
      : []
  );
  return isWanted ? earlierPlaysOf(histories, planDate, timeZone) : undefined;
};
