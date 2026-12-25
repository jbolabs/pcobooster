import { describe, expect, it } from "vitest";

import songFixture from "../../harness/fixtures/chordCharts.song.json";
import { playedKeyLabel } from "../practice/played-key";
import {
  chartTargetId,
  chartTargetLabel,
  chartTargets,
  hasChart,
  openingChart,
  readChart,
  resolveChartTarget,
} from "./chart";
import type { ChordChartArrangement } from "./detail";

const layout = {
  font: null,
  fontSize: null,
  columns: null,
  chordColor: null,
  pageSize: null,
  orientation: null,
  margin: null,
};

const arrangement = (
  overrides: Partial<ChordChartArrangement>
): ChordChartArrangement => ({
  id: "a1",
  name: "Default Arrangement",
  archived: false,
  chordChart: "",
  chordChartKey: "G",
  lyrics: "",
  keys: [
    { id: "k1", name: "Original", startingKey: "G", endingKey: null },
    { id: "k2", name: "Jordan's key", startingKey: "Bb", endingKey: null },
  ],
  layout,
  updatedAt: null,
  length: null,
  bpm: null,
  meter: null,
  sequence: [],
  notes: null,
  ...overrides,
});

describe("chart readings", () => {
  const chart = arrangement({
    chordChart: "CHORUS\n[G]Rise, my [D/F#]soul\nG     C\nAnd sing",
  });

  it("offers each key then the lyrics, and resolves an unknown target to the first", () => {
    const targets = chartTargets(chart);
    expect(targets.map(chartTargetId)).toStrictEqual([
      "key-k1",
      "key-k2",
      "lyrics",
    ]);
    expect(targets.map(chartTargetLabel)).toStrictEqual([
      "Original (G)",
      "Jordan's key (B♭)",
      "Lyrics",
    ]);
    expect(chartTargetId(resolveChartTarget(chart, "gone"))).toBe("key-k1");
    expect(
      chartTargetId(resolveChartTarget(arrangement({ keys: [] }), null))
    ).toBe("lyrics");
  });

  it("opens on the arrangement and key a link asks for, else the first chart", () => {
    const empty = arrangement({ id: "a0", name: "Empty" });
    const acoustic = { ...chart, id: "a2", name: "Acoustic" };
    const opened = (arrangementId: string | null, keyId: string | null) => {
      const shown = openingChart([empty, chart, acoustic], {
        arrangementId,
        keyId,
      });
      return shown && [shown.arrangement.id, chartTargetId(shown.target)];
    };
    expect([
      opened("a2", "k2"),
      opened("a2", null),
      opened("a2", "gone"),
      opened(null, null),
      // The one asked for has no chart, so its key says nothing about another's.
      opened("a0", "k2"),
    ]).toStrictEqual([
      ["a2", "key-k2"],
      ["a2", "key-k1"],
      ["a2", "key-k1"],
      ["a1", "key-k1"],
      ["a1", "key-k1"],
    ]);
  });

  it("moves the chords from the written key to the chosen key, spelled for it", () => {
    const reading = readChart(chart, resolveChartTarget(chart, "key-k2"));
    expect(reading.key).toBe("Bb");
    expect(reading.note).toBeNull();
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

  it("plays the song in another key with a capo's chord shapes", () => {
    const target = resolveChartTarget(chart, "key-k1");
    const song = { key: "Bb", capo: 3 };
    const reading = readChart(chart, target, song);
    expect(reading.key).toBe("Bb");
    expect(reading.fingered).toBe("G");
    expect(reading.lines[1]).toStrictEqual({
      kind: "lyric",
      segments: [
        { chord: "G", text: "Rise, my " },
        { chord: "D/F#", text: "soul" },
      ],
    });
    expect(playedKeyLabel(target, reading, song)).toBe(
      "Chords in B♭ · Capo 3, G shapes"
    );
  });

  it("writes the chart for a B♭ instrument, whatever the capo", () => {
    const target = resolveChartTarget(chart, "key-k1");
    const song = { capo: 3 };
    const reading = readChart(chart, target, song, "Bb");
    // A trumpet reads A to sound in G.
    expect([reading.key, reading.written, reading.fingered]).toStrictEqual([
      "G",
      "A",
      null,
    ]);
    expect(reading.lines[1]).toStrictEqual({
      kind: "lyric",
      segments: [
        { chord: "A", text: "Rise, my " },
        { chord: "E/G#", text: "soul" },
      ],
    });
    expect(playedKeyLabel(target, reading, song)).toBe(
      "Original (G) · Written A"
    );
  });

  it("shows the lyrics without chord lines or inline chords", () => {
    expect(readChart(chart, { kind: "lyrics" }).lines).toStrictEqual([
      { kind: "heading", text: "CHORUS" },
      { kind: "lyric", segments: [{ chord: null, text: "Rise, my soul" }] },
      { kind: "lyric", segments: [{ chord: null, text: "And sing" }] },
    ]);
  });

  it("shows chords as written, and says so, when the chart has no written key", () => {
    const unkeyed = arrangement({ chordChart: "[G]Rise", chordChartKey: null });
    const reading = readChart(unkeyed, resolveChartTarget(unkeyed, "key-k2"));
    expect(reading.key).toBeNull();
    expect(reading.note).toBe(
      "Planning Center has no key for this chart, so its chords show as written."
    );
    expect(reading.lines).toStrictEqual([
      { kind: "lyric", segments: [{ chord: "G", text: "Rise" }] },
    ]);
  });

  it("reads the fixture's charts and knows an empty chart", () => {
    const [main, archived] = songFixture.default.arrangements;
    if (main === undefined || archived === undefined) {
      throw new Error("The fixture needs two arrangements");
    }
    const fixtureChart = arrangement({
      ...main,
      keys: main.keys,
      layout,
    });
    expect(hasChart(fixtureChart)).toBeTruthy();
    expect(hasChart(arrangement({ chordChart: "  \n" }))).toBeFalsy();
    const reading = readChart(
      fixtureChart,
      resolveChartTarget(fixtureChart, "key-550112")
    );
    expect(reading.key).toBe("A");
    expect(reading.lines[1]).toStrictEqual({
      kind: "lyric",
      segments: [
        { chord: "A", text: "Morning light is " },
        { chord: "D", text: "breaking through" },
      ],
    });
  });
});
