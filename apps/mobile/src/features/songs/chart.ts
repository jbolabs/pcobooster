import { parseKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import {
  lyricsOnly,
  parseChartLines,
  readChart as readChartInKey,
} from "@pcobooster/planning-center-models/chord-chart-lines";
import type { ChartLine } from "@pcobooster/planning-center-models/chord-chart-lines";
import {
  instrumentKey,
  NO_SONG_PRACTICE,
} from "@pcobooster/planning-center-models/practice";
import type {
  SongPractice,
  TransposingInstrument,
} from "@pcobooster/planning-center-models/practice";

import { displayKey } from "../../lib/song-keys";
import { keyOptionLabel } from "./detail";
import type { ChordChartArrangement, KeyOption, SongOpenedIn } from "./detail";

/**
 * A read-only reading of an arrangement's Lyrics & Chords text (Services' ChordPro-based
 * format): section headings, chord lines over lyrics, and inline `[G]` chords, in one of the
 * arrangement's keys or as a lyrics sheet. Planning Center's own PDF of the same chart opens in
 * `chart-pdf-screen.tsx`.
 */

/** What the chart shows: one of the arrangement's keys, or its lyrics. */
export type ChartTarget =
  | { readonly kind: "key"; readonly key: KeyOption }
  | { readonly kind: "lyrics" };

export const chartTargetId = (target: ChartTarget): string =>
  target.kind === "lyrics" ? "lyrics" : `key-${target.key.id}`;

/** "Chords in G", "Jordan's key (A)", or "Lyrics" (the web's `keyLabel`). */
export const chartTargetLabel = (target: ChartTarget): string => {
  if (target.kind === "lyrics") {
    return "Lyrics";
  }
  const name = target.key.name.trim();
  const start = target.key.startingKey ?? "";
  if (name === "" || name === start) {
    return start === "" ? "Chord chart" : `Chords in ${displayKey(start)}`;
  }
  return keyOptionLabel(target.key);
};

/** Every target an arrangement offers: its keys, then the lyrics sheet. */
export const chartTargets = (
  arrangement: ChordChartArrangement
): ChartTarget[] => [
  ...arrangement.keys.map((key): ChartTarget => ({ kind: "key", key })),
  { kind: "lyrics" },
];

/** The target with `id`, else the arrangement's first. */
export const resolveChartTarget = (
  arrangement: ChordChartArrangement,
  id: string | null | undefined
): ChartTarget => {
  const targets = chartTargets(arrangement);
  return (
    targets.find((target) => chartTargetId(target) === id) ??
    targets[0] ?? { kind: "lyrics" }
  );
};

export const hasChart = (arrangement: ChordChartArrangement): boolean =>
  arrangement.chordChart.trim() !== "";

/**
 * The chart a song's page shows: the one its link asks for, else the first arrangement's that
 * has one, in its first key. Null when no arrangement has a chart.
 */
export const openingChart = (
  arrangements: readonly ChordChartArrangement[],
  { arrangementId, keyId }: SongOpenedIn
): {
  readonly arrangement: ChordChartArrangement;
  readonly target: ChartTarget;
} | null => {
  const withCharts = arrangements.filter(hasChart);
  const asked = withCharts.find(({ id }) => id === arrangementId);
  const arrangement = asked ?? withCharts[0];
  return arrangement === undefined
    ? null
    : {
        arrangement,
        target: resolveChartTarget(
          arrangement,
          asked === undefined || keyId === null ? null : `key-${keyId}`
        ),
      };
};

export interface ChartReading {
  readonly lines: readonly ChartLine[];
  /** The key the chords sound in; null for lyrics or an unknown key. */
  readonly key: string | null;
  /** The key a capo's chord shapes are in; null without a capo or a known key. */
  readonly fingered: string | null;
  /** The key a B♭ or E♭ instrument reads it in; null in concert pitch. */
  readonly written: string | null;
  /** Why the chords show as written instead of in the chosen key, if they do. */
  readonly note: string | null;
}

/**
 * The arrangement's chart for `target`: chords moved from the key they are written in
 * (`chordChartKey`) to the target key's starting key, or the lyrics with chords removed. A key
 * and capo chosen to play in (`song`) win over the target's key. When Planning Center has no
 * written key, the chords show as written, and the reading says so. For a B♭ or E♭ instrument
 * they move on to the key it reads, and a capo has no part in that.
 */
export const readChart = (
  arrangement: ChordChartArrangement,
  target: ChartTarget,
  song: SongPractice = NO_SONG_PRACTICE,
  instrument?: TransposingInstrument
): ChartReading => {
  if (target.kind === "lyrics") {
    return {
      lines: lyricsOnly(parseChartLines(arrangement.chordChart)),
      key: null,
      fingered: null,
      written: null,
      note: null,
    };
  }
  const soundingKey = song.key ?? target.key.startingKey;
  const source = {
    chordChart: arrangement.chordChart,
    writtenKey: arrangement.chordChartKey,
  };
  const { lines, keys, note } = readChartInKey({
    ...source,
    soundingKey,
    capo: instrument === undefined ? song.capo : 0,
  });
  const key = keys.sounding?.name ?? null;
  const written =
    keys.sounding === null || instrument === undefined
      ? null
      : instrumentKey(keys.sounding, instrument).name;
  return {
    lines:
      written === null
        ? lines
        : readChartInKey({ ...source, soundingKey: written, capo: 0 }).lines,
    key,
    fingered:
      song.capo === 0 || instrument !== undefined
        ? null
        : (keys.fingered?.name ?? null),
    written,
    note:
      key !== null && parseKey(soundingKey) === null
        ? `This key has no starting key in Planning Center, so the chords show in ${displayKey(key)} as written.`
        : note,
  };
};
