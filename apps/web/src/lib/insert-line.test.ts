import { describe, expect, it } from "vitest";

import { insertLine } from "@/lib/insert-line";

/** Inserts CHORUS where `|` marks the caret, or over the text between two of them. */
const withChorus = (marked: string): string => {
  const [before = "", selected = "", after] = marked.split("|");
  const selecting = after !== undefined;
  const value = `${before}${selected}${after ?? ""}`;
  const { at, insert } = insertLine(value, before.length, "CHORUS", selecting);
  return `${value.slice(0, at)}${insert}|${value.slice(at)}`;
};

describe(insertLine, () => {
  it("goes above the line the caret is in, leaving its chords whole", () => {
    expect(withChorus("[G]Morning\nWe sing a[G|]gain")).toBe(
      "[G]Morning\nCHORUS\n|We sing a[G]gain"
    );
  });

  it("goes above selected lines without replacing them", () => {
    expect(withChorus("Verse\n|Sing\nLoud|\nEnd")).toBe(
      "Verse\nCHORUS\n|Sing\nLoud\nEnd"
    );
  });

  it("starts a new line after a finished one", () => {
    expect(withChorus("Morning light|")).toBe("Morning light\nCHORUS\n|");
    expect(withChorus("Morning|\nEvening")).toBe("Morning\nCHORUS\n|\nEvening");
  });

  it("uses the line itself when it is blank or the caret starts it", () => {
    expect(withChorus("|")).toBe("CHORUS\n|");
    expect(withChorus("Verse\n\n|")).toBe("Verse\n\nCHORUS\n|");
    expect(withChorus("|Sing")).toBe("CHORUS\n|Sing");
  });
});
