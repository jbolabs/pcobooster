import {
  isChordLine,
  isSectionHeading,
  transposeChordChartText,
  transposeHeading,
} from "@pcobooster/planning-center-models/chord-chart";
import { parseKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import { describe, expect, it } from "vitest";

const keyE = parseKey("E");
const keyG = parseKey("G");

describe(isSectionHeading, () => {
  it.each([
    "VERSE 1",
    "Chorus",
    "PRE-CHORUS",
    "Bridge 2:",
    "TAG (x2)",
    "CHORUS 2x",
    "INSTRUMENTAL",
    "BRIDGE 1: (x2)",
    "Chorus (2x)",
  ])("recognizes %s", (line) => {
    expect(isSectionHeading(line)).toBeTruthy();
  });

  it.each(["Verse of my life", "Amazing grace", "[G]Chorus"])(
    "leaves %s as lyrics",
    (line) => {
      expect(isSectionHeading(line)).toBeFalsy();
    }
  );
});

describe(isChordLine, () => {
  it("accepts chords with bar lines and repeats", () => {
    expect(isChordLine("D          Bm       G          D")).toBeTruthy();
    expect(isChordLine("| G | D/F# | Em | C | x2")).toBeTruthy();
    expect(isChordLine("| F  | Am | G | -II- |  (2x)")).toBeTruthy();
    expect(isChordLine("G -//- D (3x)")).toBeTruthy();
  });

  it("accepts pushes, beat counts, lone bass notes, and parenthesized chords", () => {
    expect(isChordLine("Am7    Bm7     | Em / * D/E / / |")).toBeTruthy();
    expect(isChordLine("     /D      C     D   Em 4,3")).toBeTruthy();
    expect(isChordLine("(Em)  D/F#   G      D")).toBeTruthy();
  });

  it("rejects lyric lines", () => {
    expect(isChordLine("Be thou my vision")).toBeFalsy();
    expect(isChordLine("A mighty fortress")).toBeFalsy();
  });
});

describe(transposeChordChartText, () => {
  it("rewrites inline chords and keeps chord lines aligned", () => {
    if (keyE === null || keyG === null) {
      throw new Error("Test keys did not parse");
    }
    expect(
      transposeChordChartText(
        "VERSE\n[E]Beyond [C#m]all\nE    B\nLyrics here",
        keyE,
        keyG
      )
    ).toBe("VERSE\n[G]Beyond [Em]all\nG    D\nLyrics here");
  });

  it("moves a key named in a heading, and no other words", () => {
    if (keyE === null || keyG === null) {
      throw new Error("Test keys did not parse");
    }
    expect(
      transposeChordChartText(
        "CHORUS (KEY OF E)\n[E]Beyond\nThe key of E is home",
        keyE,
        keyG
      )
    ).toBe("CHORUS (KEY OF G)\n[G]Beyond\nThe key of E is home");
  });

  it("transposes chord lines that carry pushes and beat counts", () => {
    if (keyE === null || keyG === null) {
      throw new Error("Test keys did not parse");
    }
    expect(
      transposeChordChartText("(Em)  /B   E * 4,3\nLyrics here", keyE, keyG)
    ).toBe("(Gm)  /D   G * 4,3\nLyrics here");
  });

  it("keeps trailing spaces and Windows line endings on chord lines", () => {
    if (keyE === null || keyG === null) {
      throw new Error("Test keys did not parse");
    }
    expect(
      transposeChordChartText("E    B  \r\n[E]Beyond\r\n", keyE, keyG)
    ).toBe("G    D  \r\n[G]Beyond\r\n");
  });
});

describe(transposeHeading, () => {
  it.each([
    ["CHORUS (KEY OF B)", "CHORUS (KEY OF Db)"],
    ["CHORUS 2 (KEY OF BB)", "CHORUS 2 (KEY OF C)"],
    ["Bridge (key: F#m)", "Bridge (key: G#m)"],
    ["Verse 3 (key change to C, softly)", "Verse 3 (key change to D, softly)"],
    ["TAG (KEY E)\r", "TAG (KEY F#)\r"],
  ])("moves the key named in %s up a tone", (heading, moved) => {
    expect(transposeHeading(heading, 2)).toBe(moved);
  });

  it.each([
    "CHORUS 2",
    "BRIDGE (keys drop out)",
    "Verse 2 (same key, a cappella)",
    "Verse 2 (key a cappella)",
    "Tag (band only)",
  ])("leaves %s alone", (heading) => {
    expect(transposeHeading(heading, 2)).toBe(heading);
  });
});
