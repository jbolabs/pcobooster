import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearCachedSongSearch,
  normalizeSongSearchQuery,
  readCachedSongSearch,
  writeCachedSongSearch,
} from "@/lib/song-search-cache";

const installLocalStorageMock = () => {
  const storage = new Map<string, string>();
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
};

const songs = (): SongCatalogEntry[] => [
  {
    id: "song-1",
    title: "Build My Life",
    author: "Pat Barrett",
    themes: "Adoration, Worship",
    hidden: false,
    lastScheduledAt: new Date("2026-02-15T00:00:00.000Z"),
    matchScore: 120,
  },
];

describe("song search cache", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    installLocalStorageMock();
  });

  it("normalizes query casing and whitespace", () => {
    expect(normalizeSongSearchQuery("  Build My Life  ")).toBe("build my life");
  });

  it("round-trips song results and restores date fields", () => {
    const savedAt = new Date("2026-05-23T16:00:00.000Z").getTime();
    vi.spyOn(Date, "now").mockReturnValue(savedAt);

    writeCachedSongSearch("Build My Life", songs());

    const cached = readCachedSongSearch(" build my life ");

    expect(cached?.savedAt).toBe(savedAt);
    expect(cached?.data[0].title).toBe("Build My Life");
    expect(cached?.data[0].lastScheduledAt).toBeInstanceOf(Date);
    expect(cached?.data[0].lastScheduledAt?.toISOString()).toBe(
      "2026-02-15T00:00:00.000Z"
    );
  });

  it("does not read a different query snapshot", () => {
    writeCachedSongSearch("build", songs());

    expect(readCachedSongSearch("build")?.data[0].title).toBe("Build My Life");
    expect(readCachedSongSearch("life")).toBeUndefined();
  });

  it("clears song search snapshots without touching unrelated storage", () => {
    writeCachedSongSearch("build", songs());
    writeCachedSongSearch("life", songs());
    window.localStorage.setItem("unrelated", "keep");
    expect(readCachedSongSearch("life")?.data[0].title).toBe("Build My Life");

    clearCachedSongSearch();

    expect(readCachedSongSearch("build")).toBeUndefined();
    expect(readCachedSongSearch("life")).toBeUndefined();
    expect(window.localStorage.getItem("unrelated")).toBe("keep");
  });
});
