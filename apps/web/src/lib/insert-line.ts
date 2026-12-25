/** Text to put in place at a point, such as a section heading on its own line. */
export interface LineInsert {
  readonly at: number;
  readonly insert: string;
}

/**
 * Where a heading or code goes when the caret, or the start of a selection, is at `caret`.
 * It always gets a line of its own and never splits or replaces what is written: above the
 * line the caret is in, or below it when the caret is at the line's end.
 */
export const insertLine = (
  value: string,
  caret: number,
  line: string,
  selecting: boolean
): LineInsert => {
  const lineStart = value.slice(0, caret).lastIndexOf("\n") + 1;
  const nextBreak = value.indexOf("\n", caret);
  const lineEnd = nextBreak === -1 ? value.length : nextBreak;
  const written = value.slice(lineStart, lineEnd).trim() !== "";
  if (written && !selecting && caret > lineStart && caret === lineEnd) {
    return { at: caret, insert: `\n${line}\n` };
  }
  return { at: lineStart, insert: `${line}\n` };
};
