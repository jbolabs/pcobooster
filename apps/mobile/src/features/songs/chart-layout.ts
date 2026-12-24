import type {
  ChartLine,
  ChartSegment,
} from "@pcobooster/planning-center-models/chord-chart-lines";

/**
 * Lays chart lines out for a narrow screen. Planning Center's text is written for a page, so its
 * chords must stay over their own words when a line wraps on a phone or the text grows.
 */

/** Pieces of one word that never part: `[G]a[D]maz` is one word with two chords. */
export interface ChartWord {
  readonly pieces: readonly ChartSegment[];
  /** Whether a space follows the word. */
  readonly spaced: boolean;
}

const CHORD_TOKEN = /\S+/gu;
const WORD_OR_SPACE = /\s+|\S+/gu;
const SPACE = /^\s/u;

/** A chord line over a lyric, as the lyric split where each chord starts. */
const chordsOverLyric = (chords: string, lyric: string): ChartSegment[] => {
  const segments: ChartSegment[] = [];
  const tokens = [...chords.matchAll(CHORD_TOKEN)];
  const lead = lyric.slice(0, tokens[0]?.index ?? 0);
  if (lead !== "") {
    segments.push({ chord: null, text: lead });
  }
  for (const [position, token] of tokens.entries()) {
    segments.push({
      chord: token[0],
      text: lyric.slice(token.index, tokens[position + 1]?.index),
    });
  }
  return segments;
};

/**
 * Joins each chord line to the plain lyric under it, so both wrap together. A chord line with no
 * lyric below (an intro, a turnaround) stays a line of its own.
 */
export const joinChordLines = (lines: readonly ChartLine[]): ChartLine[] => {
  const joined: ChartLine[] = [];
  for (const line of lines) {
    const above = joined.at(-1);
    if (
      line.kind === "lyric" &&
      above?.kind === "chords" &&
      line.segments.every((segment) => segment.chord === null)
    ) {
      const lyric = line.segments.map((segment) => segment.text).join("");
      joined[joined.length - 1] = {
        kind: "lyric",
        segments: chordsOverLyric(above.text, lyric),
      };
    } else {
      joined.push(line);
    }
  }
  return joined;
};

/** A lyric line's words, each with the chords that fall on it. */
export const chartWords = (segments: readonly ChartSegment[]): ChartWord[] => {
  const words: ChartWord[] = [];
  let pieces: ChartSegment[] = [];
  const finish = (spaced: boolean) => {
    if (pieces.length > 0) {
      words.push({ pieces, spaced });
      pieces = [];
    }
  };
  for (const segment of segments) {
    let { chord } = segment;
    for (const [token] of segment.text.matchAll(WORD_OR_SPACE)) {
      if (SPACE.test(token)) {
        // A chord before a space is played on its own, between words.
        if (chord !== null) {
          pieces.push({ chord, text: "" });
          chord = null;
        }
        finish(true);
      } else {
        pieces.push({ chord, text: token });
        chord = null;
      }
    }
    if (chord !== null) {
      pieces.push({ chord, text: "" });
    }
  }
  finish(false);
  return words;
};
