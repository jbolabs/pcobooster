import { describe, expect, it } from "vitest";

import {
  activeFirst,
  addableKeys,
  arrangementFacts,
  arrangementFactsLine,
  arrangementPickerDetail,
  arrangementRows,
  chartActionLabel,
  formatLength,
  historyDateLabel,
  historyNamesArrangements,
  historyRowDetail,
  historyRowFullLabel,
  historyServiceTypeId,
  keyEndingLabel,
  keyLabel,
  missingChartLabel,
  planningCenterArrangementUrl,
  copyrightLabel,
  keyChoiceLabel,
  keyContextLabel,
  songCreditParts,
  sungAgoLabel,
  sungInPastYearLabel,
  songFacts,
  songFileGroups,
  unusedFileName,
  parseSongLink,
  ownKeyName,
  songDetailsEdit,
  songNotes,
  withoutEmoji,
  songPageSelection,
  splitSongHistory,
} from "./song-detail";
import type { ChartArrangementSummary, SongHistoryEntry } from "./song-detail";
import type { ArrangementOption, KeyOption } from "./types";

const now = new Date("2026-10-07T18:00:00.000Z");
const zone = "America/Los_Angeles";

const entry = (
  sortDate: string,
  serviceTypeName: string,
  overrides: Partial<SongHistoryEntry> = {}
): SongHistoryEntry => ({
  planId: `plan-${sortDate}`,
  serviceTypeId: serviceTypeName === "" ? null : `st-${serviceTypeName}`,
  serviceTypeName,
  sortDate: new Date(sortDate),
  keyName: "Original",
  startingKey: "G",
  arrangementName: "Default Arrangement",
  ...overrides,
});

// Newest first, as `songs.history` answers.
const history = [
  entry("2026-11-07T03:00:00.000Z", "Special Events"),
  entry("2026-11-01T17:00:00.000Z", "Sunday Gathering"),
  // Saturday evening in Los Angeles, Sunday in UTC.
  entry("2026-10-04T03:30:00.000Z", "Sunday Gathering", {
    startingKey: "A",
    keyName: "Jordan's key",
  }),
  entry("2026-08-16T16:00:00.000Z", "Youth Night", {
    arrangementName: "Acoustic",
  }),
  entry("2025-12-21T17:00:00.000Z", "Sunday Gathering"),
];

describe("song history facts", () => {
  it("splits upcoming plans soonest first from past plans newest first", () => {
    const { upcoming, past } = splitSongHistory(history, now);
    expect(upcoming.map((row) => row.serviceTypeName)).toStrictEqual([
      "Sunday Gathering",
      "Special Events",
    ]);
    expect(past.map((row) => row.sortDate.toISOString())).toStrictEqual([
      "2026-10-04T03:30:00.000Z",
      "2026-08-16T16:00:00.000Z",
      "2025-12-21T17:00:00.000Z",
    ]);
  });

  it("labels facts on the org's calendar, with the next plan and the keys it was sung in", () => {
    expect(songFacts(history, now, zone, false)).toStrictEqual([
      {
        label: "Last sung",
        value: "Oct 3",
        caption: "4d ago",
        accessibilityValue: "Sat, Oct 3, 2026",
      },
      {
        label: "Next",
        value: "Nov 1",
        caption: "Sunday Gathering",
        accessibilityValue: "Sun, Nov 1, 2026",
      },
      {
        label: "Past year",
        value: "3 times",
        caption: "Sung in A, G",
        accessibilityValue: "3 times",
      },
    ]);
  });

  it("counts a history Planning Center cut off at its page as a floor", () => {
    expect(songFacts(history, now, zone, true).at(2)?.value).toBe("3+ times");
    expect(songFacts(history.slice(3, 4), now, zone, false).at(2)?.value).toBe(
      "Once"
    );
  });

  it("counts only the times sung in the heading over the history", () => {
    expect([
      sungInPastYearLabel(history, now, false),
      sungInPastYearLabel(history, now, true),
      sungInPastYearLabel(history.slice(3, 4), now, false),
      // Two plans, both still ahead.
      sungInPastYearLabel(history.slice(0, 2), now, false),
    ]).toStrictEqual([
      "3 times in the past year",
      "3+ times in the past year",
      "Once in the past year",
      "Not sung in the past year",
    ]);
  });

  it("names only the keys it was sung in, not a key planned ahead", () => {
    const planned = [
      entry("2026-12-06T17:00:00.000Z", "Sunday Gathering", {
        startingKey: "B",
      }),
      ...history,
    ];
    expect(songFacts(planned, now, zone, false).at(2)?.caption).toBe(
      "Sung in A, G"
    );
  });

  it("says Today and Yesterday by the congregation's calendar, not 24-hour spans", () => {
    // 9 PM Saturday in Los Angeles, read at 8 AM Sunday there: under 24 hours, but yesterday.
    const sunday = new Date("2026-10-04T15:00:00.000Z");
    expect([
      sungAgoLabel(new Date("2026-10-04T04:00:00.000Z"), sunday, zone),
      sungAgoLabel(new Date("2026-10-04T14:00:00.000Z"), sunday, zone),
      sungAgoLabel(new Date("2026-09-20T17:00:00.000Z"), sunday, zone),
    ]).toStrictEqual(["Yesterday", "Today", "2w ago"]);
  });

  it("counts a plan exactly at now with the past rows and as the last time sung", () => {
    const atNow = entry(now.toISOString(), "Sunday Gathering", {
      startingKey: "C",
    });
    const facts = songFacts([atNow], now, zone, false);
    expect([
      splitSongHistory([atNow], now).past.length,
      facts.at(0)?.caption,
      facts.at(2)?.value,
      facts.at(2)?.caption,
    ]).toStrictEqual([1, "Today", "Once", "Sung in C"]);
  });

  it("says plainly when the song was never sung or planned", () => {
    expect(songFacts([], now, zone, false)).toStrictEqual([
      {
        label: "Last sung",
        value: "Not in the past year",
        caption: null,
        accessibilityValue: "Not in the past year",
      },
      {
        label: "Next",
        value: "Not planned",
        caption: null,
        accessibilityValue: "Not planned",
      },
      {
        label: "Past year",
        value: "0 times",
        caption: null,
        accessibilityValue: "0 times",
      },
    ]);
  });

  it("names arrangements only when the history spans several, and named keys", () => {
    expect(historyNamesArrangements(history)).toBeTruthy();
    expect(historyNamesArrangements(history.slice(0, 2))).toBeFalsy();
    expect(historyRowDetail(history[2], true)).toBe(
      "Default Arrangement · Jordan's key"
    );
    expect(historyRowDetail(history[0], false)).toBeNull();
  });

  it("labels a history row with its full org-zone day and how it was sung", () => {
    expect(historyRowFullLabel(history[2], zone)).toBe(
      "Sat, Oct 3, 2026 · Default Arrangement · Jordan's key"
    );
    expect(historyRowFullLabel(history[3], zone)).toBe(
      "Sun, Aug 16, 2026 · Acoustic"
    );
  });

  it("dates history rows with the weekday, and the year only when it is needed", () => {
    expect(
      historyDateLabel(new Date("2026-10-04T03:30:00.000Z"), now, zone)
    ).toBe("Sat, Oct 3");
    expect(
      historyDateLabel(new Date("2025-12-21T17:00:00.000Z"), now, zone)
    ).toBe("Dec 21, 2025");
    expect(
      historyDateLabel(new Date("2027-01-24T17:00:00.000Z"), now, zone)
    ).toBe("Sun, Jan 24");
  });
});

const option = (overrides: Partial<ArrangementOption>): ArrangementOption => ({
  id: "a",
  name: "Default",
  sequence: [],
  length: null,
  bpm: null,
  meter: null,
  archived: false,
  keys: [],
  ...overrides,
});

const key = (
  id: string,
  startingKey: string | null,
  overrides: Partial<KeyOption> = {}
): KeyOption => ({
  id,
  name: "Original",
  startingKey,
  endingKey: null,
  ...overrides,
});

const chartArrangement = (
  overrides: Partial<ChartArrangementSummary>
): ChartArrangementSummary => ({
  id: "a",
  name: "Default",
  archived: false,
  keys: [],
  sequence: [],
  length: null,
  bpm: null,
  meter: null,
  ...overrides,
});

describe("arrangements", () => {
  it("lists active arrangements before archived ones with length, tempo, and meter", () => {
    const rows = arrangementRows([
      option({ id: "old", archived: true, name: "" }),
      option({ id: "main", bpm: 74, meter: "4/4", length: 300 }),
    ]);
    expect(rows.map((row) => [row.id, row.name, row.facts])).toStrictEqual([
      ["main", "Default", "5:00 · 74 bpm · 4/4"],
      ["old", "Untitled arrangement", null],
    ]);
  });

  it("reads facts and sequence from the chart's arrangements until options load", () => {
    const rows = arrangementRows(undefined, [
      chartArrangement({
        id: "c",
        bpm: 70,
        length: 253,
        sequence: ["V1", "C"],
      }),
    ]);
    expect(rows.map((row) => [row.id, row.facts, row.sequence])).toStrictEqual([
      ["c", "4:13 · 70 bpm", ["V1", "C"]],
    ]);
    expect(activeFirst([])).toStrictEqual([]);
  });

  it("splits the facts line into values and units, leaving unset facts out", () => {
    expect(
      arrangementFacts({ length: 253, bpm: 70, meter: " 6/8 " })
    ).toStrictEqual([
      { label: "Length", value: "4:13", unit: null },
      { label: "Tempo", value: "70", unit: "bpm" },
      { label: "Meter", value: "6/8", unit: null },
    ]);
    expect(arrangementFactsLine({ length: 0, bpm: 0, meter: "" })).toBeNull();
  });

  it("formats lengths", () => {
    expect(formatLength(3723)).toBe("1:02:03");
    expect(formatLength(0)).toBeNull();
  });

  it("reads options under the latest service type the song was sung at", () => {
    expect(historyServiceTypeId(history)).toBe("st-Special Events");
    expect(
      historyServiceTypeId([entry("2026-01-04T17:00:00.000Z", "")])
    ).toBeNull();
    expect(historyServiceTypeId([])).toBeNull();
  });

  it("encodes Planning Center links", () => {
    expect(planningCenterArrangementUrl("5 01", "a/1")).toBe(
      "https://services.planningcenteronline.com/songs/5%2001/arrangements/a%2F1"
    );
  });
});

describe("keys", () => {
  it("labels a key by where it starts, adding its own name", () => {
    expect(
      [
        key("1", "G"),
        key("2", "A", { name: "Jordan's key" }),
        key("3", null, { name: "Choir" }),
        key("4", null, { name: "" }),
      ].map(keyLabel)
    ).toStrictEqual(["G", "A · Jordan's key", "Choir", "No key"]);
  });

  it("notes a key that ends somewhere else", () => {
    expect(keyEndingLabel(key("1", "G", { endingKey: "A" }))).toBe("Ends in A");
    expect(keyEndingLabel(key("1", "G", { endingKey: "G" }))).toBeNull();
    expect(keyContextLabel(key("1", "G", { endingKey: "A" }))).toBe("G → A");
    expect(keyContextLabel(key("2", "Bb"))).toBe("Bb");
  });

  it("offers a key by where it goes and the name someone gave it", () => {
    expect(keyChoiceLabel(key("1", "G"))).toBe("G");
    expect(keyChoiceLabel(key("1", "G", { endingKey: "A" }))).toBe("G → A");
    expect(
      keyChoiceLabel(key("1", "G", { endingKey: "A", name: "Jordan’s key" }))
    ).toBe("G → A · Jordan’s key");
    expect(keyChoiceLabel(key("2", null, { name: "Choir" }))).toBe("Choir");
  });

  it("names the chart action and a missing chart by the key", () => {
    expect(chartActionLabel(key("1", "G"))).toBe("Chart in G");
    expect(chartActionLabel(key("2", null, { name: "Choir" }))).toBe(
      "Chart in Choir"
    );
    expect(chartActionLabel(null)).toBe("Chart");
    expect(missingChartLabel(key("1", "Bb"))).toBe("No chart in Bb yet");
    expect(missingChartLabel(null)).toBe("No lyrics sheet yet");
  });

  it("tells arrangements apart by tempo and distinct starting keys", () => {
    expect(
      arrangementPickerDetail({
        bpm: 70,
        keys: [key("1", "G"), key("2", "A"), key("3", "G", { name: "Low" })],
      })
    ).toBe("70 bpm · G, A");
    expect(arrangementPickerDetail({ bpm: null, keys: [] })).toBe("");
  });
});

describe("song page selection", () => {
  const acoustic = chartArrangement({
    id: "acoustic",
    keys: [key("k-g", "G"), key("k-a", "A")],
  });
  const archived = chartArrangement({
    id: "old",
    archived: true,
    keys: [key("k-c", "C")],
  });
  const arrangements = [archived, acoustic];

  it("keeps an arrangement and key the URL names", () => {
    const selection = songPageSelection(arrangements, {
      arrangement: "old",
      key: "k-c",
    });
    expect({
      order: selection.arrangements.map(({ id }) => id),
      arrangement: selection.arrangement?.id,
      key: selection.key?.id,
      search: selection.search,
      stale: selection.stale,
    }).toStrictEqual({
      order: ["acoustic", "old"],
      arrangement: "old",
      key: "k-c",
      search: { arrangement: "old", key: "k-c" },
      stale: false,
    });
  });

  it("falls back to the first active arrangement and key, asking to replace the URL", () => {
    expect(
      songPageSelection(arrangements, { arrangement: "gone", key: "k-c" })
    ).toMatchObject({
      search: { arrangement: "acoustic", key: "k-g" },
      stale: true,
    });
    expect(songPageSelection(arrangements, {})).toMatchObject({
      search: { arrangement: "acoustic", key: "k-g" },
      stale: true,
    });
  });

  it("shows the lyrics sheet for an arrangement without keys, dropping a key from the URL", () => {
    const selection = songPageSelection([chartArrangement({ id: "bare" })], {
      arrangement: "bare",
      key: "k-g",
    });
    expect([selection.key, selection.search, selection.stale]).toStrictEqual([
      null,
      { arrangement: "bare", key: undefined },
      true,
    ]);
  });

  it("has nothing to show for a song without arrangements", () => {
    const selection = songPageSelection([], { arrangement: "a" });
    expect([selection.arrangement, selection.stale]).toStrictEqual([
      null,
      true,
    ]);
  });
});

const files = [
  { id: "lyrics", keyId: null },
  { id: "bass-g", keyId: "k-g" },
  { id: "keys-g", keyId: "k-g" },
  { id: "bass-a", keyId: "k-a" },
  { id: "stray", keyId: "k-gone" },
];
const groupIds = (
  groups: ReturnType<typeof songFileGroups<(typeof files)[number]>>
) => groups.map((group) => [group.label, group.files.map(({ id }) => id)]);

describe("credits, files, and notes", () => {
  it("lists writers, CCLI number, and the full copyright, skipping missing parts", () => {
    expect(
      songCreditParts({
        author: "Joel Davies and Aodhan King",
        ccliNumber: 6_605_236,
        copyright: "2013 Hillsong Music Publishing",
      })
    ).toStrictEqual([
      "Joel Davies and Aodhan King",
      "CCLI 6605236",
      "© 2013 Hillsong Music Publishing",
    ]);
    expect(
      songCreditParts({ author: " ", ccliNumber: null, copyright: null })
    ).toStrictEqual([]);
  });

  it("marks only a bare year and holder with ©", () => {
    expect(
      [
        "2013 Hillsong Music Publishing",
        "Original test fixture",
        "© 2013 Hillsong",
        "(c) 2001 Integrity",
        "Copyright 1998 Vineyard Songs",
        "Public domain.",
        "Words: Public Domain",
        "Music: 2004 sixsteps",
      ].map(copyrightLabel)
    ).toStrictEqual([
      "© 2013 Hillsong Music Publishing",
      "© Original test fixture",
      "© 2013 Hillsong",
      "(c) 2001 Integrity",
      "Copyright 1998 Vineyard Songs",
      "Public domain.",
      "Words: Public Domain",
      "Music: 2004 sixsteps",
    ]);
  });

  it("shows a writer field that repeats the copyright once", () => {
    expect(
      songCreditParts({
        author: "Public Domain",
        ccliNumber: 22_025,
        copyright: "Public Domain",
      })
    ).toStrictEqual(["Public Domain", "CCLI 22025"]);
  });

  it("scopes key files to the chosen key when there are two or more keys", () => {
    expect(
      groupIds(
        songFileGroups(
          files,
          [key("k-g", "G"), key("k-a", "A", { name: "Jordan" })],
          "k-a"
        )
      )
    ).toStrictEqual([
      ["Arrangement", ["lyrics"]],
      ["A · Jordan", ["bass-a"]],
      ["Other keys", ["stray"]],
    ]);
  });

  it("groups every key's files under their key with one key", () => {
    expect(
      groupIds(songFileGroups(files.slice(0, 3), [key("k-g", "G")], null))
    ).toStrictEqual([
      ["Arrangement", ["lyrics"]],
      ["G", ["bass-g", "keys-g"]],
    ]);
  });

  it("puts the arrangement's notes before the song's, leaving blank ones out", () => {
    expect(
      songNotes({ notes: " Capo 2 " }, { notes: "Written for Easter" })
    ).toStrictEqual([
      { source: "Arrangement", text: "Capo 2" },
      { source: "Song", text: "Written for Easter" },
    ]);
    expect(songNotes(null, { notes: "  " })).toStrictEqual([]);
  });
});

const names = (group: { readonly keys: readonly { name: string }[] }) =>
  group.keys.map(({ name }) => name);

describe(addableKeys, () => {
  it("offers majors and minors to an arrangement without keys", () => {
    const groups = addableKeys([]);

    expect(groups).toHaveLength(2);
    expect(names(groups[0])).toContain("Bb");
    expect(names(groups[1])).toContain("F#m");
  });

  it("offers only the kind an arrangement has, with its own keys taken", () => {
    const groups = addableKeys([
      { id: "1", name: "Sarah", startingKey: "Em", endingKey: null },
      { id: "2", name: "", startingKey: "Am", endingKey: "Bm" },
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].keys.filter(({ taken }) => taken)).toStrictEqual([
      { name: "Em", taken: true },
    ]);
  });
});

describe(unusedFileName, () => {
  it.each([
    ["Lead sheet.pdf", [], "Lead sheet.pdf"],
    ["Lead sheet.pdf", ["lead sheet.PDF"], "Lead sheet (2).pdf"],
    [
      "Lead sheet.pdf",
      ["Lead sheet.pdf", "Lead sheet (2).pdf"],
      "Lead sheet (3).pdf",
    ],
    ["Click", ["Click"], "Click (2)"],
    [".notes", [".notes"], ".notes (2)"],
  ])("names %s beside %j as %s", (name, taken, expected) => {
    expect(unusedFileName(name, taken)).toBe(expected);
  });
});

describe(ownKeyName, () => {
  it.each([
    {
      name: "Jordan’s key",
      startingKey: "A",
      endingKey: "A",
      own: "Jordan’s key",
    },
    { name: "Original", startingKey: "A", endingKey: null, own: "Original" },
    { name: "A", startingKey: "A", endingKey: "A", own: "" },
    { name: "G -> A", startingKey: "G", endingKey: "A", own: "" },
  ])("finds “$own” in $name", ({ own, ...named }) => {
    expect(ownKeyName({ id: "1", ...named })).toBe(own);
  });
});

describe(songDetailsEdit, () => {
  const saved = {
    title: "Still Waters",
    author: "Jo Writer ",
    copyright: "2020 Example",
  };

  it("sends only what changed, and an empty credit to clear it", () => {
    expect(
      songDetailsEdit(saved, {
        title: " Still Waters (Psalm 23) ",
        author: "Jo Writer",
        copyright: "",
      })
    ).toStrictEqual({ title: "Still Waters (Psalm 23)", copyright: "" });
  });

  it("keeps the title when it was emptied", () => {
    expect(
      songDetailsEdit(saved, { ...saved, title: "  ", author: "Al Writer" })
    ).toStrictEqual({ author: "Al Writer" });
    expect(songDetailsEdit(saved, { ...saved, title: "" })).toBeNull();
  });
});

describe(withoutEmoji, () => {
  it("leaves out emoji and keeps every other letter and mark", () => {
    expect(withoutEmoji("Capo 2 + 🔥start soft, José 👨‍👩‍👧")).toBe(
      "Capo 2 + start soft, José "
    );
  });
});

describe(parseSongLink, () => {
  it.each([
    [
      " https://www.youtube.com/watch?v=abc123DEF45 ",
      "https://www.youtube.com/watch?v=abc123DEF45",
      "YouTube",
    ],
    ["youtu.be/abc123DEF45", "https://youtu.be/abc123DEF45", "YouTube"],
    [
      "http://files.example.org/charts/Lead%20sheet.pdf?dl=1",
      "https://files.example.org/charts/Lead%20sheet.pdf?dl=1",
      "Lead sheet.pdf",
    ],
    ["www.example.org/demo", "https://www.example.org/demo", "example.org"],
  ])("reads %s", (text, url, name) => {
    expect(parseSongLink(text)).toStrictEqual({ url, name });
  });

  it("refuses text that isn't a web address", () => {
    expect(
      [
        "",
        "Song of the Harbor",
        "harbor",
        "mailto:sam@example.org",
        "https://sam:pass@example.org",
        "ftp://example.org",
      ].map((text) => parseSongLink(text))
    ).toStrictEqual([null, null, null, null, null, null]);
  });
});
