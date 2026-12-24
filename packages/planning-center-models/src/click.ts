/**
 * The practice click: an arrangement's tempo and meter as beats, and those beats as sound. The
 * samples are made here so every app plays the same click; each app only has to loop them.
 */

const SECONDS_PER_MINUTE = 60;
const SLOWEST_BPM = 20;
const FASTEST_BPM = 400;
const DEFAULT_BEATS = 4;
const MOST_BEATS = 16;
/** A 6/8 tempo this fast counts eighth notes; a slower one counts the dotted quarter. */
const EIGHTHS_FROM_BPM = 100;
const EIGHTHS_PER_PULSE = 3;
/** A count-in is at least this many beats, so a two-beat bar is counted twice. */
const SHORTEST_COUNT_IN = 3;

export interface Click {
  readonly bpm: number;
  readonly secondsPerBeat: number;
  /** One bar, beat by beat; a strong beat sounds higher. */
  readonly bar: readonly ("strong" | "weak")[];
  /** How many bars are counted in before the click settles. */
  readonly countInBars: number;
}

const METER = /^\s*(?<beats>\d{1,2})\s*\/\s*(?<unit>\d{1,2})\s*$/u;

const barOf = (bpm: number, meter: string | null): Click["bar"] => {
  const parsed = METER.exec(meter ?? "")?.groups;
  const written = Number(parsed?.beats ?? DEFAULT_BEATS);
  const beats = written >= 1 && written <= MOST_BEATS ? written : DEFAULT_BEATS;
  const compound =
    parsed?.unit === "8" &&
    beats > EIGHTHS_PER_PULSE &&
    beats % EIGHTHS_PER_PULSE === 0;
  if (compound && bpm < EIGHTHS_FROM_BPM) {
    return Array.from({ length: beats / EIGHTHS_PER_PULSE }, (_, beat) =>
      beat === 0 ? "strong" : "weak"
    );
  }
  return Array.from({ length: beats }, (_, beat) =>
    beat === 0 || (compound && beat % EIGHTHS_PER_PULSE === 0)
      ? "strong"
      : "weak"
  );
};

/** The click for an arrangement, or null when Planning Center has no usable tempo for it. */
export const arrangementClick = (arrangement: {
  readonly bpm: number | null;
  readonly meter: string | null;
}): Click | null => {
  const { bpm, meter } = arrangement;
  if (bpm === null || !(bpm >= SLOWEST_BPM && bpm <= FASTEST_BPM)) {
    return null;
  }
  const bar = barOf(bpm, meter);
  return {
    bpm,
    secondsPerBeat: SECONDS_PER_MINUTE / bpm,
    bar,
    countInBars: Math.ceil(SHORTEST_COUNT_IN / bar.length),
  };
};

const STRONG_HZ = 1600;
const WEAK_HZ = 1000;
const LOUDNESS = 0.6;
const CLICK_SECONDS = 0.04;
/** How fast each click dies away; by its end it is silent, so the loop has no seam. */
const DECAY_PER_SECOND = 140;

/**
 * One pass of the click as mono samples from -1 to 1: `countIn` strikes every beat strong, so the
 * ear knows the song hasn't started; `bar` is the bar to loop after it.
 */
export const clickSamples = (
  click: Click,
  part: "countIn" | "bar",
  sampleRate: number
): Float32Array<ArrayBuffer> => {
  const beats =
    part === "bar"
      ? click.bar
      : Array.from(
          { length: click.bar.length * click.countInBars },
          () => "strong" as const
        );
  const samples = new Float32Array(
    Math.round(beats.length * click.secondsPerBeat * sampleRate)
  );
  const strike = Math.round(CLICK_SECONDS * sampleRate);
  for (const [beat, strength] of beats.entries()) {
    const start = Math.round(beat * click.secondsPerBeat * sampleRate);
    const hertz = strength === "strong" ? STRONG_HZ : WEAK_HZ;
    for (let index = 0; index < strike; index += 1) {
      const time = index / sampleRate;
      samples[start + index] =
        LOUDNESS *
        Math.sin(2 * Math.PI * hertz * time) *
        Math.exp(-DECAY_PER_SECOND * time);
    }
  }
  return samples;
};
