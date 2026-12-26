/**
 * Practice in the browser: an item's rehearsal files, and whether its chart shows as Planning
 * Center's PDF or as text. The rules shared with the iOS app live in
 * `@pcobooster/planning-center-models/practice`.
 */
import {
  byOwnPart,
  fileBelongsToItem,
  filesInOtherKeys,
  NO_OWN_PART,
} from "@pcobooster/client/song-files";
import type { OtherKeys, OwnPart } from "@pcobooster/client/song-files";
import type {
  ChordChartArrangement,
  ChordChartSongOutput,
} from "@pcobooster/contracts/http/chord-charts";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { parseKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import {
  lyricsOnly,
  readChart,
  readNumberChart,
} from "@pcobooster/planning-center-models/chord-chart-lines";
import type {
  ChartLine,
  ChartReadingInput,
} from "@pcobooster/planning-center-models/chord-chart-lines";
import type {
  ChartMode,
  SongPractice,
  TransposingInstrument,
} from "@pcobooster/planning-center-models/practice";
import { instrumentKey } from "@pcobooster/planning-center-models/practice";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { sectionPlanFiles } from "@/lib/plan-files";

export interface PracticeFiles {
  /** Charts and lead sheets, generated chord chart first. */
  readonly charts: readonly PlanFile[];
  /** The reader's own voice part, recordings, then rehearsal mixes (the full mix before its parts). */
  readonly tracks: readonly PlanFile[];
  /** Videos and linked videos. */
  readonly videos: readonly PlanFile[];
  /** Everything else, such as Word documents. */
  readonly other: readonly PlanFile[];
  /** Files named for another key than the item's, listed after the rest of their kind. */
  readonly otherKeys: OtherKeys;
}

/** The item's files by what a musician does with them. */
export const practiceFiles = (
  files: readonly PlanFile[],
  item: PlanItem,
  ownPart: OwnPart = NO_OWN_PART
): PracticeFiles => {
  const own = files.filter((file) => fileBelongsToItem(file, item));
  const otherKeys = filesInOtherKeys(own, [item]);
  const sections = sectionPlanFiles(own, otherKeys, ownPart);
  const section = (name: (typeof sections)[number]["section"]) =>
    sections.find((entry) => entry.section === name)?.files ?? [];
  return {
    charts: section("charts"),
    tracks: [...section("audio"), ...section("mix")].toSorted(
      byOwnPart(ownPart)
    ),
    videos: section("video"),
    other: section("other"),
    otherKeys,
  };
};

/**
 * A recording's name beside its song's title, without repeating it: "Alto" for
 * "Until the Dawn - Alto.mp3". The whole name when nothing else is left.
 */
export const nameBesideTitle = (name: string, title: string): string => {
  const start = title.trim();
  if (!name.toLowerCase().startsWith(start.toLowerCase())) {
    return name;
  }
  const rest = /^(?:\s*[-_:]\s*|\s+)(?<rest>\S.*?)(?:\.[a-z0-9]{2,5})?$/iu.exec(
    name.slice(start.length)
  );
  return rest?.groups?.rest ?? name;
};

/** An arrangement key Planning Center renders a chord chart PDF for. */
export interface ChartKey {
  readonly id: string;
  readonly startingKey: string | null;
}

/**
 * What the chart area shows: Planning Center's own PDF (a key's chord chart, or the lyric
 * sheet when `keyId` is null), or the chart drawn as text, for what Services doesn't render.
 */
export type ChartView =
  | { readonly kind: "pdf"; readonly keyId: string | null }
  | {
      readonly kind: "text";
      readonly reason: "capo" | "instrument" | "key" | "numbers";
    };

const sameKey = (left: string | null, right: string | null): boolean => {
  const a = parseKey(left);
  const b = parseKey(right);
  return a !== null && b !== null && a.pitch === b.pitch && a.minor === b.minor;
};

/**
 * Planning Center's PDF whenever it renders one: the lyric sheet, the plan's key, or another key
 * on the arrangement. Services renders only saved keys, and no capo, so a key the arrangement
 * lacks or a capo falls back to the text chart. So does a chart for a B♭ or E♭ instrument. Numbers are always text.
 */
export const chartView = ({
  mode,
  keys,
  planKeyId,
  chosenKey,
  capo,
  instrument,
}: {
  readonly mode: ChartMode;
  readonly keys: readonly ChartKey[];
  readonly planKeyId: string | null;
  readonly chosenKey: string | undefined;
  readonly capo: number;
  readonly instrument: TransposingInstrument | undefined;
}): ChartView => {
  if (mode === "lyrics") {
    return { kind: "pdf", keyId: null };
  }
  if (mode === "numbers") {
    return { kind: "text", reason: "numbers" };
  }
  if (instrument !== undefined) {
    return { kind: "text", reason: "instrument" };
  }
  if (capo > 0) {
    return { kind: "text", reason: "capo" };
  }
  const planKey = keys.find((key) => key.id === planKeyId);
  if (chosenKey === undefined && planKey !== undefined) {
    return { kind: "pdf", keyId: planKey.id };
  }
  const wanted = chosenKey ?? planKey?.startingKey ?? null;
  const match = keys.find((key) => sameKey(key.startingKey, wanted));
  return match === undefined
    ? { kind: "text", reason: "key" }
    : { kind: "pdf", keyId: match.id };
};

/** The item's arrangement, when it has Lyrics & Chords text to show. */
export const arrangementWithChart = (
  song: ChordChartSongOutput | undefined,
  item: PlanItem
): ChordChartArrangement | null => {
  const arrangement = song?.arrangements.find(
    (candidate) => candidate.id === item.arrangement?.id
  );
  return arrangement === undefined || arrangement.chordChart.trim() === ""
    ? null
    : arrangement;
};

export interface SongChartReading {
  readonly lines: readonly ChartLine[];
  /** What the reader should know about the key or capo, when anything. */
  readonly note: string | null;
}

/**
 * The key a B♭ or E♭ instrument reads the song in, such as `G` for a song in F, or `G to A` when
 * the plan changes key. Null when no key is known, or the chart has none and stays in concert.
 */
export const instrumentKeyLabel = (
  item: PlanItem,
  arrangement: Pick<ChordChartArrangement, "chordChartKey"> | null,
  instrument: TransposingInstrument
): string | null => {
  const chartKey = parseKey(arrangement?.chordChartKey);
  if (arrangement !== null && chartKey === null) {
    return null;
  }
  const start = parseKey(item.key?.startingKey) ?? chartKey;
  if (start === null) {
    return null;
  }
  const end = parseKey(item.key?.endingKey) ?? start;
  const from = instrumentKey(start, instrument).name;
  const to = instrumentKey(end, instrument).name;
  return from === to ? from : `${from} to ${to}`;
};

const CONCERT_KEY_NOTE =
  "Planning Center has no key for this chart, so its chords show as written, in concert pitch.";

/** The chart in the key a B♭ or E♭ instrument reads. Without a written key it can't move. */
const readInstrumentChart = (
  source: Omit<ChartReadingInput, "capo">,
  instrument: TransposingInstrument,
  mode: ChartMode
): SongChartReading => {
  const written = parseKey(source.writtenKey);
  if (written === null) {
    const { lines } = readChart({ ...source, capo: 0 });
    return { lines, note: CONCERT_KEY_NOTE };
  }
  const soundingKey = instrumentKey(
    parseKey(source.soundingKey) ?? written,
    instrument
  ).name;
  return mode === "numbers"
    ? readNumberChart({ ...source, soundingKey })
    : readChart({ ...source, soundingKey, capo: 0 });
};

/** The song's text chart as the musician reads it: in their key, capo, instrument, and mode. */
export const readSongChart = ({
  arrangement,
  item,
  song,
  instrument,
  mode,
}: {
  readonly arrangement: Pick<
    ChordChartArrangement,
    "chordChart" | "chordChartKey"
  >;
  readonly item: PlanItem;
  readonly song: SongPractice;
  readonly instrument: TransposingInstrument | undefined;
  readonly mode: ChartMode;
}): SongChartReading => {
  const source = {
    chordChart: arrangement.chordChart,
    writtenKey: arrangement.chordChartKey,
    soundingKey: song.key ?? item.key?.startingKey ?? null,
  };
  const read = (): SongChartReading => {
    if (instrument !== undefined) {
      return readInstrumentChart(source, instrument, mode);
    }
    return mode === "numbers"
      ? readNumberChart(source)
      : readChart({ ...source, capo: song.capo });
  };
  const { lines, note } = read();
  return { lines: mode === "lyrics" ? lyricsOnly(lines) : lines, note };
};

/** The audio transport's state, including terminal failures that disable stale controls. */
export interface PlaybackState {
  readonly status: "idle" | "loading" | "ready" | "failed";
  readonly playing: boolean;
  readonly time: number;
  readonly duration: number;
}

export const STOPPED_RECORDING: PlaybackState = {
  status: "idle",
  playing: false,
  time: 0,
  duration: 0,
};
export const RECORDING_FAILURE: PlaybackState = {
  ...STOPPED_RECORDING,
  status: "failed",
};
