import {
  buildSongRotation,
  nearestDates,
  rotationOfPages,
  rotationPages,
} from "@pcobooster/planning-center-models/song-rotation";
import type {
  RotationRow,
  RunSheetRead,
} from "@pcobooster/planning-center-models/song-rotation";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const songItem = (
  title: string,
  key: string | null,
  endingKey = key
): PlanItem => ({
  id: `${title} item`,
  title: `${title} (reprise)`,
  itemType: "song",
  sequence: 1,
  servicePosition: "during",
  length: 240,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: {
    id: title.toLowerCase(),
    title,
    author: "Ada Finch",
    themes: "",
    lastScheduledAt: null,
  },
  arrangement: {
    id: `${title.toLowerCase()} in ${key}`,
    name: "Default",
    sequence: [],
    length: null,
    archivedAt: null,
  },
  key: key === null ? null : { id: key, name: "", startingKey: key, endingKey },
  layout: null,
});

const service = (day: string, ...items: PlanItem[]) => ({
  sortDate: new Date(`${day}T17:00:00Z`),
  items,
});

describe("song rotation", () => {
  it("leaves out songs a held service only set aside, but not a coming one", () => {
    const backup: PlanItem = {
      ...songItem("Backup", null),
      itemType: "header",
      title: "Backup",
      song: null,
      sequence: 2,
    };
    const spare = { ...songItem("Harbor", "E"), sequence: 3 };
    const rows = buildSongRotation(
      [
        service("2026-03-15", backup, spare),
        service("2026-03-08", songItem("Lantern", "G"), backup, spare),
      ],
      1
    );
    expect(
      rows.map(({ title, playedCount, cells }) => [title, playedCount, cells])
    ).toStrictEqual([
      ["Lantern", 1, [null, ["G"]]],
      ["Harbor", 0, [["E"], null]],
    ]);
  });

  it("lines each song up with its services, most played first", () => {
    const rows = buildSongRotation(
      [
        service("2026-03-15", songItem("Harbor", "E")),
        service("2026-03-22", songItem("Harbor", "D"), songItem("Ember", "C")),
        service("2026-03-08", songItem("Lantern", "G")),
        service(
          "2026-03-01",
          songItem("Harbor", "E"),
          songItem("Lantern", "A")
        ),
        service("2026-02-22", songItem("Anchor", null)),
        service("2026-02-15", songItem("Lantern", "G", "A")),
      ],
      2
    );
    expect(rows).toStrictEqual([
      {
        songId: "lantern",
        title: "Lantern",
        arrangementId: "lantern in G",
        keyId: "G",
        playedCount: 3,
        lastPlayed: new Date("2026-03-08T17:00:00Z"),
        nextPlanned: null,
        cells: [null, null, ["G"], ["A"], null, ["G to A"]],
      },
      {
        songId: "harbor",
        title: "Harbor",
        arrangementId: "harbor in E",
        keyId: "E",
        playedCount: 1,
        lastPlayed: new Date("2026-03-01T17:00:00Z"),
        nextPlanned: new Date("2026-03-15T17:00:00Z"),
        cells: [["E"], ["D"], null, ["E"], null, null],
      },
      {
        songId: "anchor",
        title: "Anchor",
        arrangementId: "anchor in null",
        keyId: null,
        playedCount: 1,
        lastPlayed: new Date("2026-02-22T17:00:00Z"),
        nextPlanned: null,
        cells: [null, null, null, null, [], null],
      },
      {
        songId: "ember",
        title: "Ember",
        arrangementId: "ember in C",
        keyId: "C",
        playedCount: 0,
        lastPlayed: null,
        nextPlanned: new Date("2026-03-22T17:00:00Z"),
        cells: [null, ["C"], null, null, null, null],
      },
    ]);
  });

  it("finds the soonest service ahead and opens the song as it will be played there", () => {
    const [row] = buildSongRotation(
      [
        service("2026-03-15", songItem("Lantern", "G")),
        service("2026-03-22", songItem("Lantern", "A")),
        service("2026-03-08", songItem("Lantern", "D")),
      ],
      2
    );
    expect(row).toMatchObject({
      nextPlanned: new Date("2026-03-15T17:00:00Z"),
      keyId: "G",
      cells: [["G"], ["A"], ["D"]],
    });
  });

  it("leaves out a warm-up that opens the order", () => {
    const rows = buildSongRotation(
      [
        service(
          "2026-03-08",
          { ...songItem("Scales", null), length: 0, sequence: 0 },
          { ...songItem("Worship", null), itemType: "header", song: null },
          { ...songItem("Lantern", "G"), sequence: 2 }
        ),
      ],
      0
    );
    expect(rows.map(({ title }) => title)).toStrictEqual(["Lantern"]);
  });

  it("counts a song repeated in one service once and keeps both keys", () => {
    const [row] = buildSongRotation(
      [
        service(
          "2026-03-08",
          songItem("Lantern", "G"),
          songItem("Lantern", "A"),
          songItem("Lantern", "G")
        ),
      ],
      0
    );
    expect(row).toMatchObject({ playedCount: 1, cells: [["G", "A"]] });
  });

  it("leaves out songs that were never linked to the library", () => {
    const rows = buildSongRotation(
      [
        service(
          "2026-03-08",
          { ...songItem("Special", "C"), song: null },
          songItem("Lantern", "G")
        ),
      ],
      0
    );
    expect(rows.map(({ title }) => title)).toStrictEqual(["Lantern"]);
  });
});

describe("nearest dates", () => {
  it("says the last and next service on the congregation's days", () => {
    const row: RotationRow = {
      songId: "harbor",
      title: "Harbor",
      arrangementId: null,
      keyId: null,
      playedCount: 1,
      // Both are a UTC day later than in Los Angeles.
      lastPlayed: new Date("2026-03-09T02:00:00Z"),
      nextPlanned: new Date("2026-03-23T02:00:00Z"),
      cells: [["D"], ["D"]],
    };
    expect(nearestDates(row, "America/Los_Angeles")).toBe(
      "Last Mar 8 · Next Mar 22"
    );
  });
});

const plan = (day: string) => ({
  id: day,
  title: day,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  sortDate: new Date(`${day}T17:00:00Z`),
});

const read = (title: string): RunSheetRead => ({
  items: [songItem(title, "G")],
  isSettled: true,
});

const NOT_READ: RunSheetRead = { items: undefined, isSettled: false };
const FAILED: RunSheetRead = { items: undefined, isSettled: true };

const summary = (rotation: ReturnType<typeof rotationOfPages>) =>
  rotation && {
    services: rotation.services.map(({ id }) => id),
    upcomingCount: rotation.upcomingCount,
    played: rotation.rows.map(({ title, playedCount }) => [title, playedCount]),
  };

describe("rotation pages", () => {
  /** Ahead, then two windows for each of two pages. */
  const windows = [
    [plan("2026-03-15"), plan("2026-03-22")],
    [plan("2026-03-08"), plan("2026-03-01")],
    [plan("2026-02-01")],
    [plan("2025-12-28")],
    [plan("2025-11-30")],
  ];
  const pages = rotationPages(windows, 2, "2026-03-10", "America/Los_Angeles");
  const firstPage: [string, RunSheetRead][] = [
    ["2026-03-22", read("Harbor")],
    ["2026-03-15", read("Lantern")],
    ["2026-03-08", read("Harbor")],
    ["2026-03-01", read("Harbor")],
    ["2026-02-01", read("Lantern")],
  ];

  it("caps a page at twelve services held", () => {
    const daily = Array.from({ length: 28 }, (_, index) =>
      plan(`2026-02-${String(index + 1).padStart(2, "0")}`)
    );
    const [first, second] = rotationPages(
      [[], daily],
      2,
      "2026-03-10",
      "America/Los_Angeles"
    );
    expect(first?.past.at(-1)?.id).toBe("2026-02-17");
    expect(second?.past.at(-1)?.id).toBe("2026-02-05");
  });

  it("keeps the first page's counts until the second page is all read", () => {
    const settled = [true, true, true, true, true];
    const partial = new Map<string, RunSheetRead>([
      ...firstPage,
      ["2025-12-28", read("Lantern")],
      ["2025-11-30", NOT_READ],
    ]);
    expect(summary(rotationOfPages(pages, settled, partial))).toStrictEqual({
      services: [
        "2026-03-15",
        "2026-03-22",
        "2026-03-08",
        "2026-03-01",
        "2026-02-01",
      ],
      upcomingCount: 2,
      played: [
        ["Harbor", 2],
        ["Lantern", 1],
      ],
    });
    const whole = new Map<string, RunSheetRead>([
      ...partial,
      ["2025-11-30", read("Lantern")],
    ]);
    expect(
      summary(rotationOfPages(pages, settled, whole))?.played
    ).toStrictEqual([
      ["Lantern", 3],
      ["Harbor", 2],
    ]);
  });

  it("leaves out a service whose songs didn't load", () => {
    const failed = new Map<string, RunSheetRead>([
      ...firstPage,
      ["2026-03-15", FAILED],
    ]);
    expect(
      summary(rotationOfPages(pages.slice(0, 1), [true, true, true], failed))
    ).toStrictEqual({
      services: ["2026-03-22", "2026-03-08", "2026-03-01", "2026-02-01"],
      upcomingCount: 1,
      played: [
        ["Harbor", 2],
        ["Lantern", 1],
      ],
    });
  });
});
