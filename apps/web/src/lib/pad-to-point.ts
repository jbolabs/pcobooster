/** Text to insert so the caret can sit at a point past the end of the text. */
export interface PadEdit {
  /** Where the padding goes: the end of the clicked line, or of the text. */
  readonly at: number;
  readonly insert: string;
}

/**
 * Pads `value` out to `line` (0-based) and `spaces` past that line's end, adding newlines
 * when the line is below the last one. Returns null when the point is already inside the
 * text, so a click there keeps its native behavior.
 */
export const padToPoint = (
  value: string,
  line: number,
  spaces: number
): PadEdit | null => {
  const lines = value.split("\n");
  const missingLines = Math.max(0, line - (lines.length - 1));
  const padding = Math.max(0, Math.round(spaces));
  if (missingLines === 0 && padding === 0) {
    return null;
  }
  if (missingLines > 0) {
    return {
      at: value.length,
      insert: "\n".repeat(missingLines) + " ".repeat(padding),
    };
  }
  const lineEnd = lines
    .slice(0, line + 1)
    .reduce((end, text, index) => end + text.length + (index > 0 ? 1 : 0), 0);
  return { at: lineEnd, insert: " ".repeat(padding) };
};

/**
 * Width of a line from the widths of its tab-separated segments. Each tab advances to the
 * next stop, skipping one closer than half a space as browsers do (CSS Text 3 `tab-size`).
 */
export const tabbedLineWidth = (
  segmentWidths: readonly number[],
  spaceWidth: number,
  tabSize: number
): number => {
  const tabStop = spaceWidth * tabSize;
  const [first = 0, ...rest] = segmentWidths;
  let end = first;
  for (const width of rest) {
    const nextStop = (Math.floor(end / tabStop) + 1) * tabStop;
    end =
      (nextStop - end < spaceWidth / 2 ? nextStop + tabStop : nextStop) + width;
  }
  return end;
};
