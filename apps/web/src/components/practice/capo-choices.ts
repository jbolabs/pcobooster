import type { MusicalKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import {
  capoKeys,
  MAX_CAPO,
} from "@pcobooster/planning-center-models/chord-chart-lines";

interface CapoChoice {
  readonly fret: number;
  readonly name: string;
  /** "G shapes", when the song's key is known. */
  readonly playedIn: string | null;
}

/** No capo, then each fret with the chord shapes it plays the song in. */
export const capoChoices = (sounding: MusicalKey | null): CapoChoice[] =>
  Array.from({ length: MAX_CAPO + 1 }, (_, fret) => {
    const fingered = capoKeys(sounding, fret).fingered?.name;
    return {
      fret,
      name: fret === 0 ? "No capo" : `Fret ${String(fret)}`,
      playedIn:
        fret === 0 || fingered === undefined ? null : `${fingered} shapes`,
    };
  });
