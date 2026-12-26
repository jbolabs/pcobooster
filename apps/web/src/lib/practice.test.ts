import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import type {
  PlanItem,
  PlanItemType,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import {
  arrangementWithChart,
  chartView,
  instrumentKeyLabel,
  nameBesideTitle,
  practiceFiles,
  readSongChart,
} from "@/lib/practice";

const item = (
  id: string,
  itemType: PlanItemType,
  overrides: Partial<PlanItem> = {}
): PlanItem => ({
  id,
  title: `Item ${id}`,
  itemType,
  sequence: Number(id),
  servicePosition: "during",
  length: null,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: null,
  arrangement: null,
  key: null,
  layout: null,
  ...overrides,
});

const ids = (entries: readonly { readonly id: string }[]) =>
  entries.map(({ id }) => id);

const file = (
  id: string,
  providerType: string,
  filename: string,
  owner: [string, string]
): PlanFile => ({
  id,
  name: filename,
  filename,
  contentType: "",
  fileType: "",
  providerType,
  size: 0,
  hasPreview: false,
  downloadable: true,
  streamable: true,
  ownerType: owner[0],
  ownerId: owner[1],
});

const upload = (id: string, name: string, owner: [string, string]) =>
  file(id, "AttachmentS3", name, owner);

describe(practiceFiles, () => {
  const song = item("4", "song", {
    song: {
      id: "s1",
      title: "Be Enthroned",
      author: "",
      themes: "",
      lastScheduledAt: null,
    },
    arrangement: {
      id: "a1",
      name: "Default",
      sequence: [],
      length: null,
      archivedAt: null,
    },
    key: { id: "k1", name: "G", startingKey: "G", endingKey: null },
  });

  it("sorts the song's files into charts, tracks, videos, and other", () => {
    const files = practiceFiles(
      [
        file("1", "AttachmentRehearsalMixV2", "Keys: Organ", [
          "Arrangement",
          "a1",
        ]),
        file("2", "AttachmentS3", "Be Enthroned.mp3", ["Song", "s1"]),
        file("3", "AttachmentChart::Lyric", "Lyrics", ["Arrangement", "a1"]),
        file("4", "AttachmentChart::Chord", "Chord Chart in G", ["Key", "k1"]),
        file("5", "AttachmentRehearsalMixV2", "Original Mix", [
          "Arrangement",
          "a1",
        ]),
        file("6", "AttachmentYoutube", "Live video", ["Song", "s1"]),
        file("7", "AttachmentS3", "Notes.doc", ["Song", "s1"]),
        file("8", "AttachmentS3", "Other song.mp3", ["Song", "s2"]),
      ],
      song
    );
    expect({
      charts: ids(files.charts),
      tracks: ids(files.tracks),
      videos: ids(files.videos),
      other: ids(files.other),
    }).toStrictEqual({
      charts: ["4", "3"],
      tracks: ["2", "5", "1"],
      videos: ["6"],
      other: ["7"],
    });
  });

  it("lists files named for another key last, and says which key", () => {
    const files = practiceFiles(
      [
        upload("1", "Be Enthroned - Bb.pdf", ["Song", "s1"]),
        upload("2", "Be Enthroned - G.pdf", ["Song", "s1"]),
        upload("3", "Lead Sheet.pdf", ["Song", "s1"]),
        upload("4", "Demo (Bb).mp3", ["Arrangement", "a1"]),
        upload("5", "Demo.mp3", ["Arrangement", "a1"]),
        // Attached to the planned key, so its name isn't a warning.
        upload("6", "Vamp in D.pdf", ["Key", "k1"]),
      ],
      song
    );
    expect({
      charts: ids(files.charts),
      tracks: ids(files.tracks),
      otherKeys: [...files.otherKeys],
    }).toStrictEqual({
      charts: ["2", "3", "6", "1"],
      tracks: ["5", "4"],
      otherKeys: [
        ["1", "Bb"],
        ["4", "Bb"],
      ],
    });
  });

  it("puts the reader's own part first, from recordings or a mix", () => {
    const files = [
      upload("1", "Be Enthroned.mp3", ["Song", "s1"]),
      upload("2", "Be Enthroned - Alto.mp3", ["Song", "s1"]),
      file("3", "AttachmentRehearsalMixV2", "Original Mix", ["Key", "k1"]),
      file("4", "AttachmentRehearsalMixV2", "Vocals: Alto", ["Key", "k1"]),
    ];
    expect(
      ids(practiceFiles(files, song, new Set(["2", "4"])).tracks)
    ).toStrictEqual(["2", "4", "1", "3"]);
    expect(ids(practiceFiles(files, song).tracks)).toStrictEqual([
      "1",
      "2",
      "3",
      "4",
    ]);
  });

  it("opens the full mix before its parts even in another key", () => {
    const files = practiceFiles(
      [
        file("1", "AttachmentRehearsalMixV2", "Keys: Organ", ["Key", "k1"]),
        file("2", "AttachmentRehearsalMixV2", "Original Mix (C)", [
          "Arrangement",
          "a1",
        ]),
      ],
      song
    );
    expect(ids(files.tracks)).toStrictEqual(["2", "1"]);
  });
});

describe(nameBesideTitle, () => {
  it.each([
    ["Until the Dawn - Alto.mp3", "Alto"],
    ["UNTIL THE DAWN-TEN.MP3", "TEN"],
    ["Until the Dawn (Live).mp3", "(Live)"],
    ["Until the Dawn.mp3", "Until the Dawn.mp3"],
    ["Until the Dawning.mp3", "Until the Dawning.mp3"],
    ["Original Mix (C)", "Original Mix (C)"],
  ])("shows %s as %s", (name, shown) => {
    expect(nameBesideTitle(name, "Until the Dawn")).toBe(shown);
  });
});

describe(chartView, () => {
  it("draws numbers as text whatever key Planning Center renders", () => {
    expect(
      chartView({
        mode: "numbers",
        keys: [{ id: "k-a", startingKey: "A" }],
        planKeyId: "k-a",
        chosenKey: undefined,
        capo: 2,
        instrument: undefined,
      })
    ).toStrictEqual({ kind: "text", reason: "numbers" });
  });

  const keys = [
    { id: "k-a", startingKey: "A" },
    { id: "k-bb", startingKey: "Bb" },
  ];
  const base = {
    mode: "chords",
    keys,
    planKeyId: "k-a",
    chosenKey: undefined,
    capo: 0,
    instrument: undefined,
  } as const;

  it("shows Planning Center's PDF for the plan's key, another saved key, and the lyrics", () => {
    expect(chartView(base)).toStrictEqual({ kind: "pdf", keyId: "k-a" });
    expect(chartView({ ...base, chosenKey: "A#" })).toStrictEqual({
      kind: "pdf",
      keyId: "k-bb",
    });
    expect(chartView({ ...base, mode: "lyrics", capo: 3 })).toStrictEqual({
      kind: "pdf",
      keyId: null,
    });
  });

  it("draws the chart as text for a B♭ instrument, even in a key Services renders", () => {
    expect(chartView({ ...base, instrument: "Bb" })).toStrictEqual({
      kind: "text",
      reason: "instrument",
    });
  });

  it("draws the chart as text for a capo or a key Services doesn't render", () => {
    expect(chartView({ ...base, capo: 2 })).toStrictEqual({
      kind: "text",
      reason: "capo",
    });
    expect(chartView({ ...base, chosenKey: "G" })).toStrictEqual({
      kind: "text",
      reason: "key",
    });
    expect(chartView({ ...base, keys: [] })).toStrictEqual({
      kind: "text",
      reason: "key",
    });
  });
});

const charted = (id: string, chordChart: string): ChordChartArrangement => ({
  id,
  name: id,
  archived: false,
  chordChart,
  chordChartKey: null,
  lyrics: "",
  keys: [],
  updatedAt: null,
  length: null,
  bpm: null,
  meter: null,
  sequence: [],
  notes: null,
  layout: {
    font: null,
    fontSize: null,
    columns: null,
    chordColor: null,
    pageSize: null,
    orientation: null,
    margin: null,
  },
});

const planned = (id: string) =>
  item("4", "song", {
    arrangement: {
      id,
      name: id,
      sequence: [],
      length: null,
      archivedAt: null,
    },
  });

describe(arrangementWithChart, () => {
  const song = {
    song: {
      id: "s1",
      title: "Morning",
      author: "",
      ccliNumber: null,
      copyright: null,
      notes: null,
    },
    arrangements: [
      charted("acoustic", "[G]Morning"),
      charted("band", "[D]Morning"),
      charted("blank", "  \n"),
    ],
  };

  it("shows the plan's arrangement, and nothing when it has no chart text", () => {
    expect(
      ["band", "blank", "deleted"].map(
        (id) => arrangementWithChart(song, planned(id))?.chordChart ?? null
      )
    ).toStrictEqual(["[D]Morning", null, null]);
  });
});

const planKey = (startingKey: string, endingKey: string) =>
  item("1", "song", { key: { id: "k", name: "", startingKey, endingKey } });

describe(instrumentKeyLabel, () => {
  it("names the key a horn reads, through a key change", () => {
    const labels = [
      instrumentKeyLabel(planKey("F", "F"), null, "Bb"),
      instrumentKeyLabel(planKey("F", "G"), { chordChartKey: "D" }, "Bb"),
      instrumentKeyLabel(item("2", "song"), { chordChartKey: "C" }, "Eb"),
    ];
    expect(labels).toStrictEqual(["G", "G to A", "A"]);
  });

  it("names none for a chart that stays in concert pitch, or a song without a key", () => {
    const labels = [
      instrumentKeyLabel(planKey("F", "F"), { chordChartKey: null }, "Bb"),
      instrumentKeyLabel(item("2", "song"), null, "Bb"),
      instrumentKeyLabel(planKey("Bb", "Bb"), null, "Eb"),
    ];
    expect(labels).toStrictEqual([null, null, "G"]);
  });
});

/** `Rise up` with a chord over each word. */
const riseUp = (first: string, second: string) => [
  {
    kind: "lyric",
    segments: [
      { chord: first, text: "Rise " },
      { chord: second, text: "up" },
    ],
  },
];

describe(readSongChart, () => {
  // Written in D, planned in F.
  const inF = item("1", "song", {
    key: { id: "k-f", name: "", startingKey: "F", endingKey: null },
  });
  const read = (
    instrument: "Bb" | "Eb",
    mode: "chords" | "numbers",
    chordChartKey: string | null = "D"
  ) =>
    readSongChart({
      arrangement: { chordChart: "[D]Rise [A/C#]up", chordChartKey },
      item: inF,
      song: { capo: 0 },
      instrument,
      mode,
    });

  it("writes a song in F in G for a trumpet and in D for an alto sax", () => {
    expect(read("Bb", "chords").lines).toStrictEqual(riseUp("G", "D/F#"));
    expect(read("Eb", "chords").lines).toStrictEqual(riseUp("D", "A/C#"));
  });

  it("leaves numbers alone, which read the same on every instrument", () => {
    expect(read("Bb", "numbers").lines).toStrictEqual(riseUp("1", "5/7"));
  });

  it("says the chords are in concert pitch when the chart has no key", () => {
    expect(read("Bb", "chords", null)).toStrictEqual({
      lines: riseUp("D", "A/C#"),
      note: "Planning Center has no key for this chart, so its chords show as written, in concert pitch.",
    });
  });
});
