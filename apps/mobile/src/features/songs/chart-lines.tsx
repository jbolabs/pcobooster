import type {
  ChartLine,
  ChartSegment,
} from "@pcobooster/planning-center-models/chord-chart-lines";
import { Platform, StyleSheet, View } from "react-native";

import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { fontSize } from "../../design/typography";
import { displayKey } from "../../lib/song-keys";
import { chartColumns, chartWords, joinChordLines } from "./chart-layout";

/** A chord line with no lyric under it keeps its spacing in a fixed-width face. */
const MONOSPACE = Platform.select({ ios: "Menlo", default: "monospace" });

const styles = StyleSheet.create({
  chords: { fontFamily: MONOSPACE },
  comment: { fontStyle: "italic" },
  gap: { height: Spacing.md },
  heading: { paddingTop: Spacing.xs },
  columns: { alignItems: "flex-start", flexDirection: "row", gap: Spacing.xxl },
  half: { flex: 1 },
  lines: { gap: Spacing.xxs },
  lyric: { alignItems: "flex-end", flexDirection: "row", flexWrap: "wrap" },
  word: { alignItems: "flex-end", flexDirection: "row" },
});

/** Chords read a step smaller than the words under them. */
const CHORD_RATIO = 0.88;
const LINE_RATIO = 1.3;
/** Text layout drops a plain space at the end of a box, so words would touch. */
const NO_BREAK_SPACE = String.fromCodePoint(0xa0);
const WORD_POINTS = fontSize("rowTitle");

/** Text at the reader's chosen size; Dynamic Type still scales it from there. */
const sized = (points: number) => ({
  fontSize: points,
  lineHeight: points * LINE_RATIO,
  marginVertical: 0,
});

/** One piece of a word, under its chord. */
const Piece = ({
  piece,
  scale,
  spaced,
  chordRow,
}: {
  piece: ChartSegment;
  scale: number;
  /**
   * Its word has a chord. Words without one leave the row out, so a wrapped line with no chords
   * sits close under the line above; words still share a baseline.
   */
  chordRow: boolean;
  /** A space follows, and scales with the word. */
  spaced: boolean;
}) => (
  <View>
    {chordRow ? (
      <AppText
        color={colors.statusInfoText}
        font="rowDetail"
        style={[
          sized(WORD_POINTS * CHORD_RATIO * scale),
          { paddingRight: piece.chord === null ? 0 : Spacing.xs },
        ]}
        weight="semibold"
      >
        {piece.chord === null || piece.chord === ""
          ? " "
          : displayKey(piece.chord)}
      </AppText>
    ) : null}
    <AppText font="rowTitle" style={sized(WORD_POINTS * scale)}>
      {`${piece.text}${spaced || piece.text === "" ? NO_BREAK_SPACE : ""}`}
    </AppText>
  </View>
);

/** Spoken text for a lyric line: the words, with each chord named before its words. */
const spokenLyric = (segments: readonly ChartSegment[]): string =>
  segments
    .map((segment) =>
      segment.chord === null || segment.chord === ""
        ? segment.text
        : `(${segment.chord}) ${segment.text}`
    )
    .join("");

/** Gives each item a key from its position: chart lines have no other identity. */
const positioned = <Item,>(items: readonly Item[]) =>
  items.map((item, position) => ({ item, key: `item-${position}` }));

const LyricLine = ({
  segments,
  scale,
}: {
  segments: readonly ChartSegment[];
  scale: number;
}) => {
  if (segments.every((segment) => segment.chord === null)) {
    return (
      <AppText font="rowTitle" style={sized(WORD_POINTS * scale)}>
        {segments.map((segment) => segment.text).join("")}
      </AppText>
    );
  }
  return (
    <View
      accessibilityLabel={spokenLyric(segments)}
      accessible
      style={styles.lyric}
    >
      {positioned(chartWords(segments)).map(({ item, key }) => (
        <View key={key} style={styles.word}>
          {positioned(item.pieces).map((piece, position) => (
            <Piece
              chordRow={item.pieces.some(({ chord }) => chord !== null)}
              key={piece.key}
              piece={piece.item}
              scale={scale}
              spaced={item.spaced && position === item.pieces.length - 1}
            />
          ))}
        </View>
      ))}
    </View>
  );
};

const Line = ({ line, scale }: { line: ChartLine; scale: number }) => {
  if (line.kind === "heading") {
    return (
      <AppText
        accessibilityRole="header"
        color={colors.inkSecondary}
        font="sectionLabel"
        style={[sized(WORD_POINTS * CHORD_RATIO * scale), styles.heading]}
      >
        {line.text}
      </AppText>
    );
  }
  if (line.kind === "chords") {
    return (
      <AppText
        color={colors.statusInfoText}
        font="rowDetail"
        style={[sized(WORD_POINTS * CHORD_RATIO * scale), styles.chords]}
        weight="semibold"
      >
        {line.text}
      </AppText>
    );
  }
  if (line.kind === "comment") {
    return (
      <AppText
        color={colors.inkSecondary}
        font="rowDetail"
        style={[sized(WORD_POINTS * CHORD_RATIO * scale), styles.comment]}
      >
        {line.text}
      </AppText>
    );
  }
  if (line.kind === "lyric") {
    return <LyricLine scale={scale} segments={line.segments} />;
  }
  return <View style={styles.gap} />;
};

/** A chart reading as text: headings, chords over lyrics, and gaps between sections. */
export const ChartLines = ({
  lines,
  scale = 1,
  twoColumns = false,
  testID,
}: {
  lines: readonly ChartLine[];
  /** A multiple of the system text size (`chart-text-size.ts`). */
  scale?: number;
  /** Uses the width of an iPad, so more of the song shows without scrolling. */
  twoColumns?: boolean;
  testID?: string;
}) => {
  const joined = joinChordLines(lines);
  const columns = twoColumns ? chartColumns(joined) : [joined];
  return (
    <View style={styles.columns} testID={testID}>
      {positioned(columns).map((column) => (
        <View key={column.key} style={[styles.lines, styles.half]}>
          {positioned(column.item).map(({ item, key }) => (
            <Line key={key} line={item} scale={scale} />
          ))}
        </View>
      ))}
    </View>
  );
};
