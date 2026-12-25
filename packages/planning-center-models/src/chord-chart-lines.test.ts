import { parseKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import {
  capoKeys,
  chartSections,
  chordsOverWords,
  lyricsOnly,
  missingSectionsNote,
  parseChartLines,
  readChart,
  readNumberChart,
  sectionCode,
  sectionName,
  sequenceSections,
} from "@pcobooster/planning-center-models/chord-chart-lines";
import { describe, expect, it, vi } from "vitest";

describe(parseChartLines, () => {
  it("reads headings, chord lines, inline chords, comments, and breaks", () => {
    expect(
      parseChartLines(
        "VERSE 1\r\nG    D/F#   Em\nAmazing grace\n[G]Morning [C]light\n\n\nCOLUMN_BREAK\n{c: Softly}\n<t>CHORUS</t> notes"
      )
    ).toStrictEqual([
      { kind: "heading", text: "VERSE 1" },
      { kind: "chords", text: "G    D/F#   Em" },
      { kind: "lyric", segments: [{ chord: null, text: "Amazing grace" }] },
      {
        kind: "lyric",
        segments: [
          { chord: "G", text: "Morning " },
          { chord: "C", text: "light" },
        ],
      },
      { kind: "blank" },
      { kind: "comment", text: "Softly" },
      {
        kind: "lyric",
        segments: [{ chord: null, text: "CHORUS notes" }],
      },
    ]);
  });

  it("keeps inline chords on iPhone, where Hermes' matchAll drops named groups", () => {
    const hermesMatchAll = vi
      .spyOn(String.prototype, "matchAll")
      .mockImplementation(function dropNamedGroups(this: string, pattern) {
        const matches = [...new RegExp(pattern, "gu")[Symbol.matchAll](this)];
        for (const match of matches) {
          match.groups = undefined;
        }
        return matches.values();
      });
    const lines = parseChartLines("[G]Morning [C]light");
    hermesMatchAll.mockRestore();

    expect(lines).toStrictEqual([
      {
        kind: "lyric",
        segments: [
          { chord: "G", text: "Morning " },
          { chord: "C", text: "light" },
        ],
      },
    ]);
  });

  it("drops Services' bold, italic, and underline tags, whatever their case", () => {
    expect(
      parseChartLines("<b>Holy</b> is the <I>Lord</i> <u>God</U>")
    ).toStrictEqual([
      {
        kind: "lyric",
        segments: [{ chord: null, text: "Holy is the Lord God" }],
      },
    ]);
  });

  it("keeps text before the first chord and a chord with no lyric after it", () => {
    expect(parseChartLines("Oh [Em]come [D]")).toStrictEqual([
      {
        kind: "lyric",
        segments: [
          { chord: null, text: "Oh " },
          { chord: "Em", text: "come " },
          { chord: "D", text: "" },
        ],
      },
    ]);
  });
});

describe(lyricsOnly, () => {
  it("drops chord lines and inline chords, and lines left empty", () => {
    expect(
      lyricsOnly(
        parseChartLines("CHORUS\n[G]Rise, my [D/F#]soul\nG     C\n[Em]")
      )
    ).toStrictEqual([
      { kind: "heading", text: "CHORUS" },
      { kind: "lyric", segments: [{ chord: null, text: "Rise, my soul" }] },
    ]);
  });
});

describe(chordsOverWords, () => {
  it("puts each chord over the words that start in its column", () => {
    expect(
      chordsOverWords(
        parseChartLines("   G        D/F#  Em\nMy soul will sing")
      )
    ).toStrictEqual([
      {
        kind: "lyric",
        segments: [
          { chord: null, text: "My " },
          { chord: "G", text: "soul will" },
          { chord: "D/F#", text: " sing" },
          { chord: "Em", text: "" },
        ],
      },
    ]);
  });

  it("leaves chords with no words under them, and inline chords, as they are", () => {
    const lines = parseChartLines("G  D  Em\nC  D\n[G]Rise up");
    expect(chordsOverWords(lines)).toStrictEqual([
      { kind: "chords", text: "G  D  Em" },
      { kind: "chords", text: "C  D" },
      { kind: "lyric", segments: [{ chord: "G", text: "Rise up" }] },
    ]);
  });
});

describe(chartSections, () => {
  it("splits at headings and trims the gaps at each section's edges", () => {
    expect(
      chartSections(
        parseChartLines(
          "Intro riff\n\nVERSE 1\n\nLine one\n\nCHORUS\nLine two\n\n"
        )
      )
    ).toStrictEqual([
      {
        heading: null,
        lines: [
          { kind: "lyric", segments: [{ chord: null, text: "Intro riff" }] },
        ],
      },
      {
        heading: "VERSE 1",
        lines: [
          { kind: "lyric", segments: [{ chord: null, text: "Line one" }] },
        ],
      },
      {
        heading: "CHORUS",
        lines: [
          { kind: "lyric", segments: [{ chord: null, text: "Line two" }] },
        ],
      },
    ]);
  });
});

describe(sectionName, () => {
  it.each([
    ["V1", { name: "verse", number: 1 }],
    ["Verse 2", { name: "verse", number: 2 }],
    ["VERSE 3 (x2)", { name: "verse", number: 3 }],
    ["C", { name: "chorus", number: null }],
    ["Chorus 2x", { name: "chorus", number: null }],
    ["PC", { name: "pre-chorus", number: null }],
    ["Pre-Chorus 2", { name: "pre-chorus", number: 2 }],
    ["Bridge:", { name: "bridge", number: null }],
    ["Tag", { name: "tag", number: null }],
  ])("reads %s", (label, expected) => {
    expect(sectionName(label)).toStrictEqual(expected);
  });

  it("names nothing for lyrics or unknown labels", () => {
    expect(sectionName("Amazing grace")).toBeNull();
    expect(sectionName("Welcome")).toBeNull();
  });
});

describe(sectionCode, () => {
  it("shortens sequence entries and keeps unknown ones", () => {
    expect(
      ["Verse 1", "Chorus", "Pre-Chorus", "Bridge 2", "Welcome"].map(
        sectionCode
      )
    ).toStrictEqual(["V1", "C", "PC", "B2", "Welcome"]);
  });
});

describe(sequenceSections, () => {
  const sections = chartSections(
    parseChartLines("VERSE 1\na\nCHORUS\nb\nVERSE 2\nc\nBRIDGE\nd")
  );

  it("finds numbered sections, and unnumbered ones in turn", () => {
    expect(
      sequenceSections(sections, ["V", "C", "V", "C", "B", "C", "C"])
    ).toStrictEqual([0, 1, 2, 1, 3, 1, 1]);
    expect(
      sequenceSections(sections, ["Verse 2", "Verse 1", "Verse 3", "Chorus 2"])
    ).toStrictEqual([2, 0, -1, 1]);
  });

  it("finds nothing the chart lacks", () => {
    expect(sequenceSections(sections, ["Tag", "Welcome"])).toStrictEqual([
      -1, -1,
    ]);
  });
});

describe(missingSectionsNote, () => {
  const chart = "VERSE 1\na\nCHORUS\nb\nVERSE 2\nc";

  it("names each section the chart lacks once", () => {
    expect(
      missingSectionsNote(chart, ["V1", "C", "V3", "B", "Chorus 2", "Bridge"])
    ).toBe("Verse 3 and Bridge aren’t in the chart");
    expect(missingSectionsNote(chart, ["Verse 1", "Bridge", "C"])).toBe(
      "Bridge isn’t in the chart"
    );
  });

  it("only asks for the parts people sing", () => {
    // Services fills these in by itself, and bands play them without writing them down.
    const played =
      "Intro,V1,Pre-Chorus,C,Vamp,Instrumental,Breakdown,V3,Tag,Ending";
    expect(missingSectionsNote(chart, played.split(","))).toBe(
      "Verse 3 isn’t in the chart"
    );
  });

  it("lets a repeated verse hold the next one’s words", () => {
    const verses = ["Verse 1", "Verse 2", "Verse 3"];
    expect([
      missingSectionsNote("VERSE 1\na\nVERSE 2: x2\nb", verses),
      missingSectionsNote("VERSE 1: (2x)\na\nCHORUS\nb", verses),
    ]).toStrictEqual([null, "Verse 3 isn’t in the chart"]);
  });

  it("stays quiet about parts the chart names another way", () => {
    const notes = [
      missingSectionsNote("CHORUS\na\nBridge - softly\nb", ["C", "Bridge"]),
      missingSectionsNote("CHORUS\na\nVerses 1 and 2\nb", ["V1", "C"]),
      missingSectionsNote("CHORUS\na\nOUTRO\nIn joy I sing", [
        "Intro",
        "C",
        "Outro",
        "Bridge",
      ]),
    ];
    expect(notes).toStrictEqual([null, null, "Bridge isn’t in the chart"]);
  });

  it("stays quiet when the chart has no headings, or the label is the church's own", () => {
    const notes = [
      missingSectionsNote("[G]Amazing grace", ["V1", "C"]),
      missingSectionsNote(chart, ["Welcome", "V1"]),
      missingSectionsNote(chart, ["Welcome", "Bridge"]),
    ];
    expect(notes).toStrictEqual([null, null, "Bridge isn’t in the chart"]);
  });
});

describe(capoKeys, () => {
  it("plays A with G shapes on capo 2, and F#m with Em shapes", () => {
    expect(capoKeys(parseKey("A"), 2).fingered?.name).toBe("G");
    expect(capoKeys(parseKey("F#m"), 2).fingered?.name).toBe("Em");
    expect(capoKeys(parseKey("Bb"), 0).fingered?.name).toBe("Bb");
  });
});

describe(readChart, () => {
  const chordChart = "CHORUS\n[G]Rise, my [D/F#]soul\nG     C\nAnd sing";

  it("moves the chords from the written key to the key played in", () => {
    const reading = readChart({
      chordChart,
      writtenKey: "G",
      soundingKey: "Bb",
      capo: 0,
    });
    expect(reading.keys.sounding?.name).toBe("Bb");
    expect(reading.lines).toStrictEqual([
      { kind: "heading", text: "CHORUS" },
      {
        kind: "lyric",
        segments: [
          { chord: "Bb", text: "Rise, my " },
          { chord: "F/A", text: "soul" },
        ],
      },
      { kind: "chords", text: "Bb    Eb" },
      { kind: "lyric", segments: [{ chord: null, text: "And sing" }] },
    ]);
  });

  it("shows capo shapes: A with capo 2 reads in G", () => {
    const reading = readChart({
      chordChart: "[D]Holy [A/C#]is the [Bm]Lord",
      writtenKey: "D",
      soundingKey: "A",
      capo: 2,
    });
    expect(reading.keys.fingered?.name).toBe("G");
    expect(reading.lines).toStrictEqual([
      {
        kind: "lyric",
        segments: [
          { chord: "G", text: "Holy " },
          { chord: "D/F#", text: "is the " },
          { chord: "Em", text: "Lord" },
        ],
      },
    ]);
  });

  it("plays in the written key when the plan has none", () => {
    expect(
      readChart({ chordChart, writtenKey: "G", soundingKey: null, capo: 0 })
        .keys.sounding?.name
    ).toBe("G");
  });

  it("moves an unkeyed chart only for the capo, and says so", () => {
    const reading = readChart({
      chordChart: "[A]Rise",
      writtenKey: null,
      soundingKey: "A",
      capo: 2,
    });
    expect(reading.keys).toStrictEqual({ sounding: null, fingered: null });
    expect(reading.note).toBe(
      "Planning Center has no key for this chart, so its chords move only for the capo."
    );
    expect(reading.lines).toStrictEqual([
      { kind: "lyric", segments: [{ chord: "G", text: "Rise" }] },
    ]);
  });
});

describe(readNumberChart, () => {
  it("numbers chords over lyrics, inline or on their own line, in any sounding key", () => {
    const reading = readNumberChart({
      chordChart: "VERSE 1\nG       D/F#  Em7\nAmazing grace\n[C]How sweet",
      writtenKey: "G",
      soundingKey: "A",
    });

    expect(reading.lines).toStrictEqual([
      { kind: "heading", text: "VERSE 1" },
      { kind: "chords", text: "1       5/7   6m\u2077" },
      { kind: "lyric", segments: [{ chord: null, text: "Amazing grace" }] },
      { kind: "lyric", segments: [{ chord: "4", text: "How sweet" }] },
    ]);
    expect(reading.keys.sounding?.name).toBe("A");
  });

  it("names a heading's key where the band plays it", () => {
    const reading = readNumberChart({
      chordChart: "CHORUS (KEY OF A)\n[A]Amazing",
      writtenKey: "G",
      soundingKey: "A",
    });

    expect(reading.lines[0]).toStrictEqual({
      kind: "heading",
      text: "CHORUS (KEY OF B)",
    });
  });

  it("says which key a minor song counts from", () => {
    const reading = readNumberChart({
      chordChart: "[Am]Quiet",
      writtenKey: "Am",
      soundingKey: "Em",
    });

    expect(reading.note).toBe("1 is G, the relative major.");
  });

  it("leaves the chords as written when the chart has no key", () => {
    const reading = readNumberChart({
      chordChart: "[G]Amazing",
      writtenKey: null,
      soundingKey: "G",
    });

    expect(reading.lines).toStrictEqual([
      { kind: "lyric", segments: [{ chord: "G", text: "Amazing" }] },
    ]);
    expect(reading.note).toContain("no key for this chart");
  });
});
