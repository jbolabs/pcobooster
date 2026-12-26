/** The clicks a song's tempo and meter call for: how far apart, and which ones lead. */

/** A bar's first click, another beat, or a subdivision between beats. */
export type ClickLevel = "bar" | "beat" | "between";

export interface ClickTrack {
  readonly secondsPerClick: number;
  /** One bar of clicks, played over and over. */
  readonly bar: readonly ClickLevel[];
}

/** How each click sounds, the same in every app: its pitch in hertz and how loud it is, to 1. */
export const CLICK_SOUNDS: Record<
  ClickLevel,
  { readonly pitch: number; readonly volume: number }
> = {
  bar: { pitch: 1600, volume: 0.6 },
  beat: { pitch: 1100, volume: 0.4 },
  between: { pitch: 1100, volume: 0.12 },
};

const SECONDS_PER_MINUTE = 60;
/** Tempos outside this are typing slips, not songs. */
const SLOWEST_BPM = 20;
const FASTEST_BPM = 400;
/** A bar shorter than this is counted in twice, so nobody comes in on "one, two". */
const SHORTEST_COUNT_IN = 3;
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

const isTempo = (bpm: number | null | undefined): bpm is number =>
  bpm !== null && bpm !== undefined && bpm >= SLOWEST_BPM && bpm <= FASTEST_BPM;

/**
 * The click for a song, or null without a usable tempo. Meters in threes (6/8, 12/8) click every
 * eighth note with the big beats louder; the rest click each beat. An unknown meter counts four.
 */
export const clickTrack = (
  bpm: number | null | undefined,
  meter: string | null | undefined
): ClickTrack | null => {
  if (!isTempo(bpm)) {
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

/** The count before the song: every beat as loud as a bar's first, so the ear knows to wait. */
export const countIn = ({ bar }: ClickTrack): readonly ClickLevel[] => {
  const counted = bar.map((level) => (level === "between" ? level : "bar"));
  const beats = counted.filter((level) => level === "bar").length;
  return Array.from(
    { length: Math.ceil(SHORTEST_COUNT_IN / beats) },
    () => counted
  ).flat();
};

const HUNDREDTHS = 100;

/** A typed tempo, to the hundredths Planning Center keeps; null when it isn't one. */
export const readTempoText = (text: string): number | null => {
  const typed = text.trim().replace(",", ".");
  const bpm = Math.round(Number(typed) * HUNDREDTHS) / HUNDREDTHS;
  return typed !== "" && isTempo(bpm) ? bpm : null;
};

const MS_PER_MINUTE = 60_000;
/** Taps further apart than the slowest tempo start over. */
const LONGEST_TAP_GAP_MS = MS_PER_MINUTE / SLOWEST_BPM;
/** Fewer taps say little about the tempo; more than these are from before it settled. */
const FEWEST_TAPS = 4;
const TAPS_COUNTED = 12;

/** The tempo someone taps, from the times of their taps in milliseconds. */
export const tappedTempo = (taps: readonly number[]): number | null => {
  const pause = taps.findLastIndex(
    (tap, index) => tap - (taps[index - 1] ?? tap) > LONGEST_TAP_GAP_MS
  );
  const steady = taps.slice(Math.max(pause, 0)).slice(-TAPS_COUNTED);
  if (steady.length < FEWEST_TAPS) {
    return null;
  }
  const elapsed = Math.max(...steady) - Math.min(...steady);
  const bpm = Math.round((MS_PER_MINUTE * (steady.length - 1)) / elapsed);
  return isTempo(bpm) ? bpm : null;
};
