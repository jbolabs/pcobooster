import { searchSongsForAssistant } from "@pcobooster/api/modules/assistant/song-search";
import type { AssistantSongSearch } from "@pcobooster/api/modules/assistant/song-search";
import type { JsonObject } from "@pcobooster/planning-center-models/json";
import { parseMusicalKey } from "@pcobooster/planning-center-models/key-theory";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const NOW = new Date("2026-10-01T19:00:00Z");

const everySong: AssistantSongSearch = {
  words: [],
  notScheduledForDays: null,
  scheduledWithinDays: null,
  key: null,
  afterKey: null,
  minBpm: null,
  maxBpm: null,
  sort: "title",
  limit: 20,
  offset: 0,
};

interface TestSong extends JsonObject {
  title: string;
}

const library = (songs: Readonly<Record<string, TestSong>>): PCResource[] =>
  Object.entries(songs).map(([id, attributes]) => ({
    type: "Song",
    id,
    attributes,
  }));

/** One arrangement per listed song, with its tempo and keys. */
type Arrangements = Readonly<Record<string, { bpm: number; keys: string[] }>>;

const search = async (
  songs: PCResource[],
  overrides: Partial<AssistantSongSearch>,
  arrangements: Arrangements = {}
) => {
  const read: string[] = [];
  const results = await Effect.runPromise(
    searchSongsForAssistant(
      { ...everySong, ...overrides },
      {
        cacheScope: "church",
        timeZone: "America/Los_Angeles",
        now: NOW,
        songs: {
          getSongsCatalogCached: () => Effect.succeed(songs),
          getSongArrangementsWithKeys: (songId) =>
            Effect.sync(() => {
              read.push(songId);
              const arrangement = arrangements[songId];
              if (arrangement === undefined) {
                return { data: [], included: [] };
              }
              return {
                data: [
                  {
                    type: "Arrangement",
                    id: `a${songId}`,
                    attributes: { name: "Default", bpm: arrangement.bpm },
                  },
                ],
                included: arrangement.keys.map((key, index) => ({
                  type: "Key",
                  id: `${songId}-${index}`,
                  attributes: { starting_key: key },
                  relationships: {
                    arrangement: {
                      data: { type: "Arrangement", id: `a${songId}` },
                    },
                  },
                })),
              };
            }),
        },
      }
    )
  );
  return { ...results, read };
};

const titles = ({ songs }: Awaited<ReturnType<typeof search>>) =>
  songs.map(({ title }) => title);

describe(searchSongsForAssistant, () => {
  it("matches any of several words, best first, and says which matched", async () => {
    const songs = library({
      1: { title: "Amazing Grace", themes: "Mercy" },
      2: { title: "Great Are You Lord", notes: "Good after a mercy reading" },
      3: { title: "Way Maker" },
      4: { title: "Mercy", hidden: true },
    });

    const found = await search(songs, {
      words: ["mercy", "amazing grace"],
      sort: "match",
    });

    expect(
      found.songs.map(({ title, matched }) => [title, matched])
    ).toStrictEqual([
      ["Amazing Grace", ["mercy", "amazing grace"]],
      ["Great Are You Lord", ["mercy"]],
    ]);
    expect(found.read).toStrictEqual([]);
  });

  it("finds rested songs, counting days on the church's calendar", async () => {
    const songs = library({
      1: { title: "Last Sunday", last_scheduled_at: "2026-09-27T17:00:00Z" },
      // 9 PM on August 1 in Los Angeles, already August 2 in UTC.
      2: { title: "Summer", last_scheduled_at: "2026-08-02T04:00:00Z" },
      3: { title: "Never" },
      4: { title: "Next Sunday", last_scheduled_at: "2026-10-04T17:00:00Z" },
    });

    const rested = await search(songs, {
      notScheduledForDays: 61,
      sort: "rested",
    });

    expect(
      rested.songs.map(({ title, lastScheduled, daysSinceScheduled }) => [
        title,
        lastScheduled,
        daysSinceScheduled,
      ])
    ).toStrictEqual([
      ["Summer", "2026-08-01", 61],
      ["Never", null, null],
    ]);
    expect(
      titles(await search(songs, { scheduledWithinDays: 7, sort: "recent" }))
    ).toStrictEqual(["Next Sunday", "Last Sunday"]);
  });

  it("needs the key and tempo on the same arrangement", async () => {
    const songs = library({
      1: { title: "Slow in G" },
      2: { title: "Fast in G" },
      3: { title: "Slow in E" },
    });

    const found = await search(
      songs,
      { key: parseMusicalKey("G"), maxBpm: 80 },
      {
        1: { bpm: 72, keys: ["G", "A"] },
        2: { bpm: 140, keys: ["G"] },
        3: { bpm: 70, keys: ["E"] },
      }
    );

    expect(found.songs).toMatchObject([
      {
        title: "Slow in G",
        arrangements: [{ name: "Default", bpm: 72, keys: ["G", "A"] }],
      },
    ]);
  });

  it("finds songs that follow a key smoothly, and says why", async () => {
    const found = await search(
      library({ 1: { title: "Close" }, 2: { title: "Tritone" } }),
      { afterKey: parseMusicalKey("G") },
      { 1: { bpm: 72, keys: ["Db", "D"] }, 2: { bpm: 72, keys: ["Db"] } }
    );

    expect(found.songs.map(({ title, fit }) => [title, fit])).toStrictEqual([
      ["Close", { key: "D", why: "Closely related key" }],
    ]);
  });

  it("reads 20 songs' arrangements at a time and says where to continue", async () => {
    const songs = Array.from({ length: 25 }, (_, index) => ({
      type: "Song",
      id: String(index + 1),
      attributes: { title: `Song ${String(index + 1).padStart(2, "0")}` },
    }));
    const inG = { bpm: 72, keys: ["G"] };
    const key = parseMusicalKey("G");

    const first = await search(songs, { key }, { 3: inG, 24: inG });
    const second = await search(
      songs,
      { key, offset: first.nextOffset ?? 0 },
      { 3: inG, 24: inG }
    );
    const short = await search(songs, { key, limit: 1 }, { 3: inG, 24: inG });

    expect([titles(first), first.read.length, first.nextOffset]).toStrictEqual([
      ["Song 03"],
      20,
      20,
    ]);
    expect([
      titles(second),
      second.read.length,
      second.nextOffset,
    ]).toStrictEqual([["Song 24"], 5, null]);
    expect([titles(short), short.nextOffset]).toStrictEqual([["Song 03"], 3]);
  });

  it("says when the library is larger than one read covers", async () => {
    const songs = Array.from({ length: 1500 }, (_, index) => ({
      type: "Song",
      id: String(index),
      attributes: { title: `Song ${index}` },
    }));

    await expect(search(songs, { limit: 2 })).resolves.toMatchObject({
      matches: 1500,
      nextOffset: 2,
      libraryTruncated: true,
    });
  });
});
