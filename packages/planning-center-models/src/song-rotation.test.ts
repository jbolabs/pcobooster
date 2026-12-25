import { buildSongRotation } from "@pcobooster/planning-center-models/song-rotation";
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
  it("lines each song up with its services, most played first", () => {
    const rows = buildSongRotation(
      [
        service("2026-03-22", songItem("Harbor", "D"), songItem("Ember", "C")),
        service("2026-03-15", songItem("Harbor", "E")),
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
        playedCount: 3,
        lastPlayed: new Date("2026-03-08T17:00:00Z"),
        nextPlanned: null,
        cells: [null, null, ["G"], ["A"], null, ["G to A"]],
      },
      {
        songId: "harbor",
        title: "Harbor",
        arrangementId: "harbor in D",
        playedCount: 1,
        lastPlayed: new Date("2026-03-01T17:00:00Z"),
        nextPlanned: new Date("2026-03-15T17:00:00Z"),
        cells: [["D"], ["E"], null, ["E"], null, null],
      },
      {
        songId: "anchor",
        title: "Anchor",
        arrangementId: "anchor in null",
        playedCount: 1,
        lastPlayed: new Date("2026-02-22T17:00:00Z"),
        nextPlanned: null,
        cells: [null, null, null, null, [], null],
      },
      {
        songId: "ember",
        title: "Ember",
        arrangementId: "ember in C",
        playedCount: 0,
        lastPlayed: null,
        nextPlanned: new Date("2026-03-22T17:00:00Z"),
        cells: [["C"], null, null, null, null, null],
      },
    ]);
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
