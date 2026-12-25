import {
  NO_SONG_PRACTICE,
  withSongPractice,
} from "@pcobooster/planning-center-models/practice";
import type { SongPractice } from "@pcobooster/planning-center-models/practice";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { usePracticePrefs } from "@/hooks/use-practice-prefs";

/**
 * The saved capo and key for the item's arrangement, and how to change them. A B♭ or E♭
 * instrument has no capo, so one saved for the song waits until the instrument is cleared.
 */
export const useSongPractice = (item: PlanItem) => {
  const [prefs, updatePrefs] = usePracticePrefs();
  const arrangementId = item.arrangement?.id ?? null;
  const saved =
    (arrangementId === null ? undefined : prefs.songs[arrangementId]) ??
    NO_SONG_PRACTICE;
  const { instrument } = prefs;
  const setSong = (next: SongPractice) => {
    if (arrangementId !== null) {
      updatePrefs((current) => ({
        ...current,
        songs: withSongPractice(current.songs, arrangementId, {
          ...next,
          capo: instrument === undefined ? next.capo : saved.capo,
        }),
      }));
    }
  };
  const song = instrument === undefined ? saved : { ...saved, capo: 0 };
  return { prefs, updatePrefs, song, setSong };
};
