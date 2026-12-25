import { describe, expect, it } from "vitest";

import { seeSongs, songChangeNote } from "./seen-songs";
import type { SeenSongs } from "./seen-songs";

type Songs = Parameters<typeof seeSongs>[1];

const TUESDAY = "2026-01-06";
const FRIDAY = "2026-01-09";
const SATURDAY = "2026-01-10";

const song = (id: string, startingKey: string | null): Songs[number] => ({
  itemType: "song",
  title: id,
  song: { id, title: id, author: "", themes: "", lastScheduledAt: null },
  key: { id: "key", name: "", startingKey, endingKey: startingKey },
});

/** Looks at the plan on each day in turn, and says what the last look marks. */
const lookEach = (...looks: [day: string, songs: Songs][]) => {
  let seen: SeenSongs | undefined;
  for (const [day, songs] of looks) {
    seen = seeSongs(seen, songs, day);
  }
  return Object.entries(seen ?? {}).map(
    ([ref, seenSong]) => `${ref}: ${songChangeNote(seenSong) ?? "same"}`
  );
};

describe("songs since the last look", () => {
  it("marks a new key and an added song", () => {
    expect(
      lookEach(
        [TUESDAY, [song("Grace", "G"), song("Mercy", "D")]],
        [FRIDAY, [song("Grace", "A"), song("Mercy", "D"), song("Hope", "E")]]
      )
    ).toStrictEqual(["Grace: Now in A, was G", "Mercy: same", "Hope: Added"]);
  });

  it("marks nothing on the first look, or once an empty plan is filled", () => {
    expect([
      lookEach([TUESDAY, [song("Grace", "G")]]),
      lookEach([TUESDAY, []], [FRIDAY, [song("Grace", "G")]]),
    ]).toStrictEqual([["Grace: same"], ["Grace: same"]]);
  });

  it("keeps a mark for the day it was seen, and not the next", () => {
    const before: [string, Songs] = [TUESDAY, [song("Grace", "G")]];
    const after = [song("Grace", "A")];
    expect([
      lookEach(before, [FRIDAY, after], [FRIDAY, after]),
      lookEach(before, [FRIDAY, after], [SATURDAY, after]),
    ]).toStrictEqual([["Grace: Now in A, was G"], ["Grace: same"]]);
  });

  it("compares two changes in one day with the key before both", () => {
    const start: [string, Songs] = [TUESDAY, [song("Grace", "G")]];
    const inA: [string, Songs] = [FRIDAY, [song("Grace", "A")]];
    expect([
      lookEach(start, inA, [FRIDAY, [song("Grace", "B")]]),
      lookEach(start, inA, [FRIDAY, [song("Grace", "G")]]),
    ]).toStrictEqual([["Grace: Now in B, was G"], ["Grace: same"]]);
  });

  it("waits for a key to be chosen before it calls it changed", () => {
    expect([
      lookEach(
        [TUESDAY, [song("Grace", "G")]],
        [FRIDAY, [song("Grace", null)]]
      ),
      lookEach(
        [TUESDAY, [song("Grace", "G")]],
        [FRIDAY, [song("Grace", null)]],
        [SATURDAY, [song("Grace", "A")]]
      ),
      lookEach(
        [TUESDAY, [song("Grace", null)]],
        [FRIDAY, [song("Grace", "A")]]
      ),
    ]).toStrictEqual([
      ["Grace: same"],
      ["Grace: Now in A, was G"],
      ["Grace: Now in A"],
    ]);
  });

  it("reads a song the plan has twice the same in either order", () => {
    expect(
      lookEach(
        [TUESDAY, [song("Grace", "G"), song("Grace", "A")]],
        [FRIDAY, [song("Grace", "A"), song("Grace", "G")]]
      )
    ).toStrictEqual(["Grace: same"]);
  });
});
