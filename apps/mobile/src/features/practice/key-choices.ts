import {
  keyName,
  parseKey,
} from "@pcobooster/planning-center-models/chord-chart-chords";
import {
  capoKeys,
  MAX_CAPO,
} from "@pcobooster/planning-center-models/chord-chart-lines";

const PITCHES = Array.from({ length: 12 }, (_, pitch) => pitch);

/**
 * The keys to try a song in that its arrangement doesn't have, in the song's mode and up from C.
 * None when Planning Center has no written key, since the chords can't move to a named one.
 */
export const otherKeys = (
  writtenKey: string | null,
  arrangementKeys: readonly (string | null)[]
): string[] => {
  const written = parseKey(writtenKey);
  if (written === null) {
    return [];
  }
  const offered = new Set(arrangementKeys.map((key) => parseKey(key)?.name));
  return PITCHES.flatMap((pitch) => {
    const name = keyName(pitch, written.minor);
    return offered.has(name) ? [] : [name];
  });
};

export interface CapoChoice {
  readonly capo: number;
  /** The key whose chord shapes this fret plays; null when the song's key is unknown. */
  readonly fingered: string | null;
}

/** No capo, then each fret with the shapes it plays the sounding key in. */
export const capoChoices = (soundingKey: string | null): CapoChoice[] => {
  const sounding = parseKey(soundingKey);
  return Array.from({ length: MAX_CAPO + 1 }, (_, capo) => ({
    capo,
    fingered: capoKeys(sounding, capo).fingered?.name ?? null,
  }));
};
