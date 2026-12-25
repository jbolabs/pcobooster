/**
 * Practice: a musician steps through the plan's songs with each one's chart and recordings.
 * Pure rules the web and the iOS app share: what steps, the order played, the practice
 * preferences, and the times and loops of a recording.
 */
import { transposeKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import type { MusicalKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import { spareIdsOf } from "@pcobooster/planning-center-models/spare-items";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";
import { Schema } from "effect";

/** Songs and media are what a band rehearses; Next and Previous step through them. */
const isStep = (item: PlanItem): boolean =>
  item.itemType === "song" || item.itemType === "media";

/** The plan's steps in order, without a warm-up kept as a song: it has nothing to rehearse. */
export const practiceSteps = (items: readonly PlanItem[]): PlanItem[] => {
  const warmUpId = warmUpIdOf(items);
  return items.filter((item) => isStep(item) && item.id !== warmUpId);
};

/** The steps the service plans on, which are numbered; backups are practiced without a number. */
export const numberedSteps = (items: readonly PlanItem[]): PlanItem[] => {
  const spareIds = spareIdsOf(items);
  return practiceSteps(items).filter(({ id }) => !spareIds.has(id));
};

export interface SetlistGroup {
  /** The header the items sit under; null for items before the first header. */
  readonly header: PlanItem | null;
  readonly items: readonly PlanItem[];
}

/** The run sheet under its headers, in service order, leaving out empty headers. */
export const practiceSetlist = (items: readonly PlanItem[]): SetlistGroup[] => {
  const groups: { header: PlanItem | null; items: PlanItem[] }[] = [];
  for (const item of items) {
    if (item.itemType === "header") {
      groups.push({ header: item, items: [] });
      continue;
    }
    const current = groups.at(-1);
    if (current === undefined) {
      groups.push({ header: null, items: [item] });
    } else {
      current.items.push(item);
    }
  }
  return groups.filter((group) => group.items.length > 0);
};

/** The item to show: the one asked for when the plan has it, else the first song, ahead of an opening countdown. */
export const resolvePracticeItem = (
  items: readonly PlanItem[],
  itemId?: string
): PlanItem | null => {
  const steps = practiceSteps(items);
  return (
    items.find((item) => item.id === itemId && item.itemType !== "header") ??
    steps.find((item) => item.itemType === "song") ??
    steps[0] ??
    items.find((item) => item.itemType !== "header") ??
    null
  );
};

/** The song or media before or after `current` in service order; null at either end. */
export const adjacentStep = (
  items: readonly PlanItem[],
  current: PlanItem,
  direction: "previous" | "next"
): PlanItem | null => {
  const index = items.findIndex((item) => item.id === current.id);
  if (index === -1) {
    return null;
  }
  const steps = new Set(practiceSteps(items));
  const after = items.slice(index + 1);
  const before = items.slice(0, index).toReversed();
  return (
    (direction === "next" ? after : before).find((item) => steps.has(item)) ??
    null
  );
};

/** Where `current` sits among the numbered steps, counting from one; null for other items. */
export const stepPosition = (
  items: readonly PlanItem[],
  current: PlanItem
): { readonly position: number; readonly total: number } | null => {
  const steps = numberedSteps(items);
  const index = steps.findIndex((item) => item.id === current.id);
  return index === -1 ? null : { position: index + 1, total: steps.length };
};

/** The order the song is played in this plan: its own sequence, else the arrangement's. */
export const playedSequence = (item: PlanItem): readonly string[] =>
  item.customArrangementSequence.length > 0
    ? item.customArrangementSequence
    : (item.arrangement?.sequence ?? []);

/** Chart text sizes, smallest first; the default is the middle one. */
export const CHART_TEXT_SIZES = ["sm", "base", "lg", "xl", "2xl"] as const;
export type ChartTextSize = (typeof CHART_TEXT_SIZES)[number];

export const CHART_MODES = ["chords", "numbers", "lyrics"] as const;
export type ChartMode = (typeof CHART_MODES)[number];

export const isChartMode = (value: string | null): value is ChartMode =>
  CHART_MODES.some((mode) => mode === value);

/** Instruments whose music is written in another key than the band hears. */
export const TRANSPOSING_INSTRUMENTS = ["Bb", "Eb"] as const;
export type TransposingInstrument = (typeof TRANSPOSING_INSTRUMENTS)[number];

export const isTransposingInstrument = (
  value: string
): value is TransposingInstrument =>
  TRANSPOSING_INSTRUMENTS.some((instrument) => instrument === value);

export const INSTRUMENT_NAMES: Record<TransposingInstrument, string> = {
  Bb: "B♭ instrument",
  Eb: "E♭ instrument",
};

/** How far above the key heard it is written: a trumpet's (B♭) C sounds B♭, an alto sax's E♭. */
const WRITTEN_ABOVE: Record<TransposingInstrument, number> = { Bb: 2, Eb: 9 };

/** The key a B♭ or E♭ instrument reads to sound in `sounding`: G on trumpet for a song in F. */
export const instrumentKey = (
  sounding: MusicalKey,
  instrument: TransposingInstrument
): MusicalKey => transposeKey(sounding, WRITTEN_ABOVE[instrument]);

const songPracticeSchema = Schema.Struct({
  /** The key chosen to practice in; absent plays the plan's key. */
  key: Schema.optional(Schema.String),
  capo: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 11 })),
});
export type SongPractice = typeof songPracticeSchema.Type;

/** By arrangement: a capo and key belong to how a song is played, not to one plan. */
export const songPracticesSchema = Schema.Record(
  Schema.String,
  songPracticeSchema
);
export type SongPractices = typeof songPracticesSchema.Type;

/** What a musician last set, kept in this browser: the chart's look, their instrument, and each song's capo. */
export const practicePrefsSchema = Schema.Struct({
  textSize: Schema.Literals(CHART_TEXT_SIZES),
  mode: Schema.Literals(CHART_MODES),
  /** What the musician plays, when its music is written in another key. */
  instrument: Schema.optional(Schema.Literals(TRANSPOSING_INSTRUMENTS)),
  songs: songPracticesSchema,
});
export type PracticePrefs = typeof practicePrefsSchema.Type;

export const DEFAULT_PRACTICE_PREFS: PracticePrefs = {
  textSize: "base",
  mode: "chords",
  songs: {},
};

export const NO_SONG_PRACTICE: SongPractice = { capo: 0 };

/** One step bigger or smaller, stopping at the ends. */
export const stepTextSize = (
  size: ChartTextSize,
  step: 1 | -1
): ChartTextSize => {
  const index = CHART_TEXT_SIZES.indexOf(size) + step;
  return CHART_TEXT_SIZES[
    Math.min(Math.max(index, 0), CHART_TEXT_SIZES.length - 1)
  ];
};

/** Saves a song's capo and key, forgetting songs left at the plan's key with no capo. */
export const withSongPractice = (
  songs: SongPractices,
  arrangementId: string,
  song: SongPractice
): SongPractices => {
  const { [arrangementId]: _previous, ...others } = songs;
  const isDefault = song.capo === 0 && song.key === undefined;
  return isDefault ? others : { ...others, [arrangementId]: song };
};

const SECONDS_PER_MINUTE = 60;

/** A media time as `m:ss`, such as `3:07`. */
export const formatPlaybackTime = (seconds: number): string => {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const minutes = Math.floor(whole / SECONDS_PER_MINUTE);
  const rest = whole % SECONDS_PER_MINUTE;
  return `${String(minutes)}:${String(rest).padStart(2, "0")}`;
};

/** Playback speeds a musician slows a part down to, or nudges up. */
export const PLAYBACK_RATES = [0.5, 0.75, 0.9, 1, 1.1, 1.25] as const;

export interface LoopRegion {
  readonly start: number;
  readonly end: number;
}

export const LOOP_STEP = 0.1;
const DEFAULT_PASSAGE_SECONDS = 15;

/** A short passage around the playhead, kept inside the recording. */
export const initialLoop = (time: number, duration: number): LoopRegion => {
  const start = Math.max(0, Math.min(time, duration - DEFAULT_PASSAGE_SECONDS));
  return { start, end: Math.min(duration, start + DEFAULT_PASSAGE_SECONDS) };
};

export type LoopEdge = "start" | "end";

const TENTHS_PER_MINUTE = SECONDS_PER_MINUTE * 10;

/** Absorbs float error so 30.3 stored as 30.2999… still reads 30.3. */
const TENTH_EPSILON = 1e-6;

/**
 * A time to the tenth of a second, such as `1:05.2`. It truncates like `formatPlaybackTime`,
 * so both read the same second.
 */
export const formatLoopTime = (seconds: number): string => {
  const tenths = Number.isFinite(seconds)
    ? Math.max(0, Math.floor(seconds * 10 + TENTH_EPSILON))
    : 0;
  const minutes = Math.floor(tenths / TENTHS_PER_MINUTE);
  const rest = tenths % TENTHS_PER_MINUTE;
  const whole = String(Math.floor(rest / 10)).padStart(2, "0");
  return `${String(minutes)}:${whole}.${String(rest % 10)}`;
};
