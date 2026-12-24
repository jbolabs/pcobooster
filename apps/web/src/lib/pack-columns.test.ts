import { describe, expect, it } from "vitest";

import { packColumns } from "@/lib/pack-columns";

const overview = (rows: { people: number; songs: number; times: number }) =>
  packColumns([
    { key: "people", rows: rows.people },
    { key: "songs", rows: rows.songs },
    { key: "times", rows: rows.times },
    { key: "files", rows: 0 },
  ]);

describe(packColumns, () => {
  it("puts files under people on an ordinary Sunday", () => {
    expect(overview({ people: 7, songs: 4, times: 3 })).toStrictEqual([
      ["people", "files"],
      ["songs", "times"],
    ]);
  });

  it("fills the space beside a long team list", () => {
    expect(overview({ people: 15, songs: 4, times: 3 })).toStrictEqual([
      ["people"],
      ["songs", "times", "files"],
    ]);
  });

  it("fills the space beside a long song list", () => {
    expect(overview({ people: 1, songs: 10, times: 3 })).toStrictEqual([
      ["people", "times", "files"],
      ["songs"],
    ]);
  });
});
