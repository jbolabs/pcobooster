import type { SongPractice } from "@pcobooster/planning-center-models/practice";

import { displayKey } from "../../lib/song-keys";
import { chartTargetLabel } from "../songs/chart";
import type { ChartReading, ChartTarget } from "../songs/chart";

/** "Chords in B♭ · Capo 3, G shapes", or "· Written C" for an instrument; the target's own name while the song is in its key. */
export const playedKeyLabel = (
  target: ChartTarget,
  reading: ChartReading,
  song: SongPractice
): string => {
  if (target.kind === "lyrics") {
    return chartTargetLabel(target);
  }
  const key =
    song.key === undefined
      ? chartTargetLabel(target)
      : `Chords in ${displayKey(song.key)}`;
  if (reading.written !== null) {
    return `${key} · Written ${displayKey(reading.written)}`;
  }
  if (song.capo === 0) {
    return key;
  }
  const fingering =
    reading.fingered === null ? "" : `, ${displayKey(reading.fingered)} shapes`;
  return `${key} · Capo ${song.capo}${fingering}`;
};
