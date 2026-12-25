import { earlierPlaysOf } from "@pcobooster/planning-center-models/earlier-plays";
import { newSongItems } from "@pcobooster/planning-center-models/plan-set-insights";
import type { DatedPlan } from "@pcobooster/planning-center-models/recent-sets";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useQueries } from "@tanstack/react-query";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { useSongHistories } from "@/hooks/use-song-histories";

const NONE: ReadonlySet<string> = new Set();

const songIdsOf = (
  items: readonly PlanItem[],
  except: ReadonlySet<string> = NONE
) =>
  items.flatMap(({ song }) =>
    song === null || except.has(song.id) ? [] : [song.id]
  );

/**
 * The items on the sets coming up whose song is new to the church. Only songs missing from the
 * played sets are looked up, once every set has loaded.
 */
export const useNewSongs = (
  serviceTypeId: string,
  {
    upcoming,
    past,
  }: { upcoming: readonly DatedPlan[]; past: readonly DatedPlan[] },
  wanted: boolean
): ReadonlySet<string> => {
  const timeZone = useOrganizationTimeZone();
  const sets = useQueries({
    queries: [...upcoming, ...past].map(({ id }) =>
      createPlanItemsQueryOptions(serviceTypeId, id)
    ),
    combine: (results) =>
      results.every(({ isPending }) => !isPending)
        ? results.map(({ data }) => data ?? [])
        : null,
  });
  const played = new Set(
    sets?.slice(upcoming.length).flatMap((items) => songIdsOf(items))
  );
  const unplayed =
    sets === null || !wanted
      ? []
      : sets
          .slice(0, upcoming.length)
          .flatMap((items) => songIdsOf(items, played));
  const histories = useSongHistories(unplayed);
  if (!wanted || sets === null || histories.size === 0) {
    return NONE;
  }
  return new Set(
    upcoming.flatMap(({ sortDate }, index) => [
      ...newSongItems(
        sets[index] ?? [],
        earlierPlaysOf(histories, sortDate, timeZone)
      ),
    ])
  );
};
