import type { NoteCategory } from "@pcobooster/contracts/http/plan-items";
import { songNotesOn } from "@pcobooster/planning-center-models/plan-item-cues";
import { lastPlanWithSong } from "@pcobooster/planning-center-models/song-library";
import type { PlanItemNote } from "@pcobooster/planning-center-models/types";
import { useQuery } from "@tanstack/react-query";

import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { useSongHistory } from "@/hooks/use-song-history";
import { PAST_ITEMS_STALE_TIME_MS } from "@/hooks/use-usual-length";

export interface LastSongNotes {
  /** The day of the plan they were written for. */
  readonly sortDate: Date;
  readonly notes: readonly PlanItemNote[];
}

/**
 * What each team was told the last time this service type had the song. Null until that is
 * known, when it had none, and for no song.
 */
export const useLastSongNotes = (
  songId: string | null,
  plan: {
    readonly serviceTypeId: string;
    readonly planId: string;
    readonly planDate: Date;
  },
  categories: readonly NoteCategory[]
): LastSongNotes | null => {
  const history = useSongHistory(songId);
  const last =
    songId === null
      ? null
      : lastPlanWithSong(history.data?.entries ?? [], plan);
  const items = useQuery({
    ...createPlanItemsQueryOptions(plan.serviceTypeId, last?.planId ?? null),
    enabled: last !== null,
    staleTime: PAST_ITEMS_STALE_TIME_MS,
  });
  if (songId === null || last === null) {
    return null;
  }
  const notes = songNotesOn(
    items.data ?? [],
    songId,
    new Set(categories.map(({ name }) => name))
  );
  return notes.length === 0 ? null : { sortDate: last.sortDate, notes };
};
