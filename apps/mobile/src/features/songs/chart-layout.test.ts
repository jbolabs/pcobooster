import { describe, expect, it } from "vitest";

import {
  chartColumns,
  chartWords,
  fitsTwoColumns,
  joinChordLines,
} from "./chart-layout";

const heading = (text: string) => ({ kind: "heading" as const, text });
const words = (text: string) => ({
  kind: "lyric" as const,
  segments: [{ chord: null, text }],
});
const sung = (text: string) => ({
  kind: "lyric" as const,
  segments: [{ chord: "G", text }],
});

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

describe("chart columns on iPad", () => {
  it("starts the right column at the section nearest the middle", () => {
    expect(
      chartColumns([
        heading("VERSE 1"),
        words("one"),
        words("two"),
        heading("CHORUS"),
        words("three"),
        words("four"),
        heading("VERSE 2"),
        words("five"),
      ])
    ).toStrictEqual([
      [heading("VERSE 1"), words("one"), words("two")],
      [
        heading("CHORUS"),
        words("three"),
        words("four"),
        heading("VERSE 2"),
        words("five"),
      ],
    ]);
  });

  it("counts the chords above a lyric as a row of their own", () => {
    // Counting lines alone, the tag (five above, four below) would beat the chorus.
    expect(
      chartColumns([
        heading("VERSE"),
        sung("one"),
        sung("two"),
        heading("CHORUS"),
        words("three"),
        heading("TAG"),
        words("four"),
        words("five"),
        words("six"),
      ])
    ).toStrictEqual([
      [heading("VERSE"), sung("one"), sung("two")],
      [
        heading("CHORUS"),
        words("three"),
        heading("TAG"),
        words("four"),
        words("five"),
        words("six"),
      ],
    ]);
  });

  it("fills the left column first when two splits are as even", () => {
    const verse = [heading("VERSE 1"), sung("one"), { kind: "blank" as const }];
    const chorus = [heading("CHORUS"), sung("two"), { kind: "blank" as const }];
    const lastVerse = [heading("VERSE 2"), sung("three")];
    expect(chartColumns([...verse, ...chorus, ...lastVerse])).toStrictEqual([
      [...verse, ...chorus],
      lastVerse,
    ]);
  });

  it("keeps one column when no section starts near the middle", () => {
    const lines = [
      heading("VERSE"),
      words("one"),
      words("two"),
      words("three"),
      words("four"),
      words("five"),
      heading("TAG"),
    ];
    expect(chartColumns(lines)).toStrictEqual([lines]);
  });

  it.each([
    ["iPad 13-inch upright", 1032, 1376, 1, true],
    ["iPad 13-inch upright, large text", 1032, 1376, 1.5, false],
    ["iPad 13-inch on its side, large text", 1376, 1032, 1.8, true],
    ["iPad 11-inch on its side", 1210, 834, 1.5, true],
    ["iPad 11-inch upright", 834, 1210, 1, false],
    ["iPhone Pro Max on its side", 956, 440, 1, false],
  ])("%s", (_name, width, height, textScale, expected) => {
    expect(fitsTwoColumns({ width, height }, textScale)).toBe(expected);
  });
});
