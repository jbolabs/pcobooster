import { describe, expect, it } from "vitest";

import { chartWords, joinChordLines } from "./chart-layout";

describe("chart layout on a phone", () => {
  it("puts each chord of a chord line on the words under its column", () => {
    expect(
      joinChordLines([
        { kind: "heading", text: "VERSE" },
        { kind: "chords", text: "    G       C" },
        {
          kind: "lyric",
          segments: [{ chord: null, text: "The morning light" }],
        },
      ])
    ).toStrictEqual([
      { kind: "heading", text: "VERSE" },
      {
        kind: "lyric",
        segments: [
          { chord: null, text: "The " },
          { chord: "G", text: "morning " },
          { chord: "C", text: "light" },
        ],
      },
    ]);
  });

  it("keeps chords that start past the end of the lyric", () => {
    expect(
      joinChordLines([
        { kind: "chords", text: "G      D" },
        { kind: "lyric", segments: [{ chord: null, text: "Sing" }] },
      ])
    ).toStrictEqual([
      {
        kind: "lyric",
        segments: [
          { chord: "G", text: "Sing" },
          { chord: "D", text: "" },
        ],
      },
    ]);
  });

  it("leaves an instrumental chord line and an inline chart alone", () => {
    const instrumental = [
      { kind: "chords", text: "G  C  D" },
      { kind: "blank" },
      { kind: "chords", text: "Em D" },
      { kind: "lyric", segments: [{ chord: "G", text: "Rise" }] },
    ] as const;
    expect(joinChordLines(instrumental)).toStrictEqual([
      { kind: "chords", text: "G  C  D" },
      { kind: "blank" },
      { kind: "chords", text: "Em D" },
      { kind: "lyric", segments: [{ chord: "G", text: "Rise" }] },
    ]);
  });

  it("breaks a lyric between words, never inside one", () => {
    expect(
      chartWords([
        { chord: "G", text: "Rise, my a" },
        { chord: "D/F#", text: "mazing soul" },
      ])
    ).toStrictEqual([
      { pieces: [{ chord: "G", text: "Rise," }], spaced: true },
      { pieces: [{ chord: null, text: "my" }], spaced: true },
      {
        pieces: [
          { chord: null, text: "a" },
          { chord: "D/F#", text: "mazing" },
        ],
        spaced: true,
      },
      { pieces: [{ chord: null, text: "soul" }], spaced: false },
    ]);
  });

  it("gives a chord with no word of its own a place between words", () => {
    expect(
      chartWords([
        { chord: "C", text: " things" },
        { chord: "G", text: "" },
      ])
    ).toStrictEqual([
      { pieces: [{ chord: "C", text: "" }], spaced: true },
      {
        pieces: [
          { chord: null, text: "things" },
          { chord: "G", text: "" },
        ],
        spaced: false,
      },
    ]);
  });
});
