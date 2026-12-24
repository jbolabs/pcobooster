import {
  NO_SONG_PRACTICE,
  withSongPractice,
} from "@pcobooster/planning-center-models/practice";
import type { SongPractice } from "@pcobooster/planning-center-models/practice";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { usePracticePrefs } from "@/hooks/use-practice-prefs";

/** The saved capo and key for the item's arrangement, and how to change them. */
export const useSongPractice = (item: PlanItem) => {
  const [prefs, updatePrefs] = usePracticePrefs();
  const arrangementId = item.arrangement?.id ?? null;
  const saved = arrangementId === null ? undefined : prefs.songs[arrangementId];
  const setSong = (next: SongPractice) => {
    if (arrangementId !== null) {
      updatePrefs((current) => withSongPractice(current, arrangementId, next));
    }
  };
  return { prefs, updatePrefs, song: saved ?? NO_SONG_PRACTICE, setSong };
};
