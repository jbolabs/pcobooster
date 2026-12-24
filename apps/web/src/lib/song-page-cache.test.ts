import type { ChordChartSongOutput } from "@pcobooster/contracts/http/chord-charts";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryKeys } from "@/lib/query-keys";
import { savedSongs } from "@/lib/song-page-cache";
import { rememberWrittenArrangement } from "@/lib/song-query-state";

const song = (id: string): ChordChartSongOutput => ({
  song: {
    id,
    title: `Song ${id}`,
    author: "Sandbox",
    ccliNumber: null,
    copyright: null,
    notes: null,
  },
  arrangements: [],
});

describe("saved songs", () => {
  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.useFakeTimers();
    vi.stubGlobal("window", {
      localStorage: {
        get length() {
          return storage.size;
        },
        getItem: (key: string) => storage.get(key) ?? null,
        key: (index: number) => [...storage.keys()][index] ?? null,
        removeItem: (key: string) => {
          storage.delete(key);
        },
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps the forty songs read last, however many are opened", () => {
    for (let id = 1; id <= 42; id += 1) {
      vi.setSystemTime(id * 1000);
      savedSongs.write(String(id), song(String(id)));
    }
    expect(
      ["1", "2", "3", "42"].map((id) => savedSongs.read(id)?.data.song.title)
    ).toStrictEqual([undefined, undefined, "Song 3", "Song 42"]);
  });

  it("shows a chart just written the next time the song opens", () => {
    const client = new QueryClient();
    savedSongs.write("20", song("20"));
    client.setQueryData(queryKeys.chordChartSong("20"), song("20"));
    rememberWrittenArrangement(client, "20", {
      id: "21",
      name: "Full band",
      archived: false,
      chordChart: "[D]Morning",
      chordChartKey: "D",
      lyrics: "Morning",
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
    expect(savedSongs.read("20")?.data.arrangements).toMatchObject([
      { name: "Full band", chordChart: "[D]Morning" },
    ]);
    client.clear();
  });
});
