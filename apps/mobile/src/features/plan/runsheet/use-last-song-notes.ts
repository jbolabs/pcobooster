import type { NoteCategory } from "@pcobooster/contracts/http/plan-items";
import { songNotesOn } from "@pcobooster/planning-center-models/plan-item-cues";
import { lastPlanWithSong } from "@pcobooster/planning-center-models/song-library";
import type { PlanItemNote } from "@pcobooster/planning-center-models/types";

import { useProductClient } from "../../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../../app-shell/visible-queries";
import { planReads } from "../reads";
import type { PlanIds } from "../reads";
import { songReads } from "./reads";
import { PAST_ITEMS_STALE_MS } from "./use-usual-length";

export interface LastSongNotes {
  /** The day of the plan they were written for. */
  readonly sortDate: Date;
  readonly notes: readonly PlanItemNote[];
}

/**
 * What each team was told the last time this service type had the song. Null until that is known,
 * when it had none, and for no song.
 */
export const useLastSongNotes = (
  songId: string | null,
  plan: PlanIds & { readonly planDate: Date },
  categories: readonly NoteCategory[]
): LastSongNotes | null => {
  const context = useProductClient();
  const history = useQuery({
    ...songReads.schedule(context, songId ?? ""),
    enabled: songId !== null,
  });
  const last =
    songId === null
      ? null
      : lastPlanWithSong(history.data?.entries ?? [], plan);
  const items = useQuery({
    ...planReads.items(context, {
      serviceTypeId: plan.serviceTypeId,
      planId: last?.planId ?? "",
    }),
    enabled: last !== null,
    staleTime: PAST_ITEMS_STALE_MS,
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
