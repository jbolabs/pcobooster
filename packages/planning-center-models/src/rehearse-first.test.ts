import {
  rehearseFirst,
  rehearsalLines,
} from "@pcobooster/planning-center-models/rehearse-first";
import type { SungBefore } from "@pcobooster/planning-center-models/rehearse-first";
import type {
  Musician,
  SongNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const row = (
  id: string,
  title: string,
  sequence: number,
  key: string | null = null,
  itemType: PlanItem["itemType"] = "song"
): PlanItem => ({
  id,
  title,
  itemType,
  sequence,
  servicePosition: "during",
  length: 240,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song:
    itemType === "song"
      ? { id: title, title, author: "", themes: "", lastScheduledAt: null }
      : null,
  arrangement: null,
  key:
    key === null
      ? null
      : {
          id: key,
          name: key,
          startingKey: key,
          endingKey: null,
        },
  layout: null,
});

/** A past by day, in the key given; "501" is the plan's own service. */
const sung = (
  plays: Record<string, string>,
  serviceTypeId = "501"
): SungBefore => ({
  entries: Object.entries(plays).map(([day, startingKey]) => ({
    serviceTypeId,
    sortDate: new Date(`${day}T18:00:00Z`),
    startingKey,
  })),
  truncated: false,
  lastBefore: null,
});

const newTo = (count: number): SongNewcomers => ({
  people: Array.from({ length: count }, (_, index) => ({
    personId: String(index),
    name: `Person ${index}`,
    positions: ["Keys"],
    serviceTimes: [],
  })),
  total: 11,
});

/** "River (G): New to 4 of 11", one line for each song. */
const lines = (
  items: readonly PlanItem[],
  histories: Record<string, SungBefore>,
  newcomers: Record<string, SongNewcomers> = {},
  toEverySong: readonly Musician[] = []
) => {
  const rehearsal = rehearseFirst(
    items,
    new Map(Object.entries(histories)),
    { bySong: new Map(Object.entries(newcomers)), toEverySong },
    {
      serviceTypeId: "501",
      todayKey: "2026-12-25",
      orgTimeZone: "America/Los_Angeles",
    }
  );
  return rehearsal === null ? [] : rehearsalLines(rehearsal);
};

const IN_G = sung({ "2026-11-01": "G" });

describe(rehearseFirst, () => {
  it("puts unsung songs first, then those new to the most people, and stops at three", () => {
    expect(
      lines(
        [
          row("a", "Dawn", 1, "G"),
          row("b", "Hill", 2, "G"),
          row("c", "River", 3, "G"),
          row("d", "Stone", 4, "G"),
        ],
        { Dawn: IN_G, Hill: IN_G, River: IN_G, Stone: sung({}) },
        { a: newTo(1), b: newTo(2), c: newTo(7) }
      )
    ).toStrictEqual([
      "Stone (G): Never sung here",
      "River (G): New to 7 of 11",
      "Hill (G): New to 2 of 11",
    ]);
  });

  it("names the last key, however it is spelled, and the hard change into a song", () => {
    expect(
      lines(
        [
          row("a", "Dawn", 1, "B"),
          row("b", "Hill", 2, "Bb"),
          row("c", "River", 3, "Bb"),
        ],
        {
          Dawn: sung({ "2026-11-01": "B", "2026-06-07": "C" }),
          Hill: sung({ "2026-11-01": "A#" }),
          River: sung({ "2026-11-01": "G" }),
        }
      )
    ).toStrictEqual([
      "River (Bb): Last time in G",
      "Hill (Bb): B to Bb: a hard jump",
    ]);
  });

  it("goes by this service's own last key before another's", () => {
    const { entries } = sung({ "2026-12-06": "C" }, "777");
    expect(
      lines([row("a", "Dawn", 1, "G")], {
        Dawn: { ...IN_G, entries: [...entries, ...IN_G.entries] },
      })
    ).toStrictEqual([]);
    expect(
      lines([row("a", "Dawn", 1, "G")], {
        Dawn: sung({ "2026-12-06": "C" }, "777"),
      })
    ).toStrictEqual(["Dawn (G): Last time in C"]);
  });

  it("lists a song in both services once, and leaves out backups and plans still ahead", () => {
    expect(
      lines(
        [
          row("a", "Dawn", 1, "G"),
          row("h", "Evening", 2, null, "header"),
          row("b", "Dawn", 3, "G"),
          row("k", "Backup", 4, null, "header"),
          row("c", "Hill", 5, "G"),
        ],
        { Dawn: sung({ "2026-12-27": "G" }), Hill: sung({}) },
        {}
      )
    ).toStrictEqual(["Dawn (G): Never sung here"]);
  });

  it("waits until every song's past is known", () => {
    const items = [row("a", "Dawn", 1, "G"), row("b", "Hill", 2, "G")];
    expect([
      lines(items, { Dawn: sung({}) }),
      lines(items, { Dawn: sung({}), Hill: IN_G }),
    ]).toStrictEqual([[], ["Dawn (G): Never sung here"]]);
  });

  it("says once, after the songs, that people are new to all of them, and lists no song for it", () => {
    const { people } = newTo(1);
    const items = [row("a", "Dawn", 1, "G"), row("b", "Hill", 2, "G")];
    expect([
      lines(items, { Dawn: IN_G, Hill: sung({}) }, {}, people),
      lines(items, { Dawn: IN_G, Hill: IN_G }, {}, newTo(2).people),
    ]).toStrictEqual([
      ["Hill (G): Never sung here", "1 person is new to every song"],
      ["2 people are new to every song"],
    ]);
  });
});
