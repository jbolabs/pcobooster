import { describe, expect, it } from "vitest";

import {
  knowOwnChange,
  removedSongs,
  removedSongsNote,
  seeSongs,
  songChangeNote,
  withSeenSongs,
} from "./seen-songs";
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

const removedOn = (seen: SeenSongs | undefined, songs: Songs, day: string) => {
  const now = seeSongs(seen, songs, day);
  return { now, note: removedSongsNote(removedSongs(now)) };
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

  it("says a song was removed, for the day that is first seen", () => {
    const start = seeSongs(
      undefined,
      [song("Grace", "G"), song("Mercy", "D"), song("Hope", "E")],
      TUESDAY
    );
    const both = removedOn(start, [song("Hope", "E")], FRIDAY);
    const again = removedOn(both.now, [song("Hope", "E")], FRIDAY);
    const next = removedOn(again.now, [song("Hope", "E")], SATURDAY);
    const back = removedOn(
      both.now,
      [song("Hope", "E"), song("Grace", "G")],
      FRIDAY
    );
    expect([both.note, again.note, next.note, back.note]).toStrictEqual([
      "Grace and Mercy were removed",
      "Grace and Mercy were removed",
      null,
      "Mercy was removed",
    ]);
  });

  it("keeps quiet about the person’s own changes, and not about others’", () => {
    const start = [song("Grace", "G"), song("Mercy", "D"), song("Hope", "E")];
    const mine = [song("Grace", "A"), song("Hope", "E"), song("Joy", "F")];
    const known = knowOwnChange(
      seeSongs(undefined, start, TUESDAY),
      start,
      mine
    );
    const notes = (songs: Songs) => {
      const { now, note } = removedOn(known, songs, FRIDAY);
      return [
        ...Object.entries(now).flatMap(([ref, seen]) => {
          const change = songChangeNote(seen);
          return change === null ? [] : [`${ref}: ${change}`];
        }),
        note,
      ];
    };
    expect([
      notes(mine),
      notes([song("Grace", "B"), song("Joy", "C"), song("Peace", "D")]),
    ]).toStrictEqual([
      [null],
      [
        "Grace: Now in B, was A",
        "Joy: Now in C, was F",
        "Peace: Added",
        "Hope was removed",
      ],
    ]);
  });

  it("has nothing new to keep when a cache reorders the same songs", () => {
    const plans = [
      {
        planId: "sunday",
        songs: {
          Mercy: { change: null, key: "D", title: "Mercy" },
          Grace: { title: "Grace", key: "G", change: null },
        },
      },
    ];
    const look = (key: string) =>
      withSeenSongs(plans, "sunday", {
        Grace: { key, title: "Grace", change: null },
        Mercy: { key: "D", title: "Mercy", change: null },
      }) === plans;

    expect([look("G"), look("A")]).toStrictEqual([true, false]);
  });
});
