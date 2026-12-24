/** The clicks a song's tempo and meter call for: how far apart, and which ones lead. */

/** A bar's first click, another beat, or a subdivision between beats. */
export type ClickLevel = "bar" | "beat" | "between";

export interface ClickTrack {
  readonly secondsPerClick: number;
  /** One bar of clicks, played over and over. */
  readonly bar: readonly ClickLevel[];
}

const SECONDS_PER_MINUTE = 60;
const EIGHTHS_PER_BEAT = 3;
/**
 * Churches write 6/8 tempos two ways: 72 counts the two big beats, 144 counts eighth notes.
 * Big beats this fast, or eighths this slow, are too rare in worship songs to mislead.
 */
const FASTEST_COMPOUND_BEAT = 110;
const METER = /^\s*(?<beats>\d{1,2})\s*\/\s*(?<unit>\d{1,2})\s*$/u;

const readMeter = (meter: string | null | undefined) => {
  const groups = METER.exec(meter ?? "")?.groups;
  const beats = Number(groups?.beats ?? 0);
  return beats > 0
    ? { beats, unit: Number(groups?.unit) }
    : { beats: 4, unit: 4 };
};

/**
 * The click for a song, or null without a tempo. Meters in threes (6/8, 12/8) click every
 * eighth note with the big beats louder; the rest click each beat. An unknown meter counts four.
 */
export const clickTrack = (
  bpm: number | null | undefined,
  meter: string | null | undefined
): ClickTrack | null => {
  if (bpm === null || bpm === undefined || bpm <= 0) {
    return null;
  }
  const { beats, unit } = readMeter(meter);
  const isCompound =
    unit === 8 && beats > EIGHTHS_PER_BEAT && beats % EIGHTHS_PER_BEAT === 0;
  if (!isCompound) {
    return {
      secondsPerClick: SECONDS_PER_MINUTE / bpm,
      bar: Array.from({ length: beats }, (_, index) =>
        index === 0 ? "bar" : "beat"
      ),
    };
  }
  const eighthsPerMinute =
    bpm <= FASTEST_COMPOUND_BEAT ? bpm * EIGHTHS_PER_BEAT : bpm;
  return {
    secondsPerClick: SECONDS_PER_MINUTE / eighthsPerMinute,
    bar: Array.from({ length: beats }, (_, index) => {
      if (index === 0) {
        return "bar";
      }
      return index % EIGHTHS_PER_BEAT === 0 ? "beat" : "between";
    }),
  };
};
