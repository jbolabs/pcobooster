import { Schema } from "effect";
import { describe, expect, it } from "vitest";

import {
  changedSongCount,
  itemChangeNote,
  knowOwnChange,
  removedSongs,
  removedSongsNote,
  seeOneSong,
  seenPlansSchema,
  seenSongsOf,
  seeSongs,
  songChangeNote,
  withSeenSongs,
} from "./seen-songs";
import type { SeenPlans, SeenSongs } from "./seen-songs";

type Songs = Parameters<typeof seeSongs>[1];

const TUESDAY = "2026-01-06";
const FRIDAY = "2026-01-09";
const SATURDAY = "2026-01-10";

const song = (
  id: string,
  startingKey: string | null,
  itemId = `${id} item`
): Songs[number] => ({
  id: itemId,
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

/** The marks on a song sung in both services, from a last look an older version saved. */
const notesFor = (known: SeenSongs, morning: string, evening: string) => {
  const songs = [
    song("Grace", morning, "morning"),
    song("Grace", evening, "evening"),
  ];
  const seen = seeSongs(known, songs, FRIDAY);
  return songs.map((item) => itemChangeNote(item, seen));
};

const storedPlans = Schema.fromJsonString(seenPlansSchema);

/** The plans as they come back from where a device keeps them. */
const savedPlans = (plans: SeenPlans): SeenPlans =>
  Schema.decodeUnknownSync(storedPlans)(Schema.encodeSync(storedPlans)(plans));

/** Whether looking at the plan again, once a look is saved, leaves nothing to save. */
const isSettled = (seen: SeenSongs, songs: Songs, day: string) => {
  const plans = savedPlans([{ planId: "sunday", songs: seen }]);
  const again = seeSongs(seenSongsOf(plans, "sunday"), songs, day);
  return withSeenSongs(plans, "sunday", again) === plans;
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
        [TUESDAY, [song("Grace", "G", "one"), song("Grace", "A", "two")]],
        [FRIDAY, [song("Grace", "A", "two"), song("Grace", "G", "one")]]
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

  it("marks only the service whose key changed when a song is in both", () => {
    const start = seeSongs(
      undefined,
      [song("Grace", "G", "morning"), song("Grace", "G", "evening")],
      TUESDAY
    );
    const notes = (...songs: Songs[number][]) => {
      const seen = seeSongs(start, songs, FRIDAY);
      return songs.map((item) => itemChangeNote(item, seen));
    };
    expect([
      notes(song("Grace", "G", "morning"), song("Grace", "A", "evening")),
      notes(song("Grace", "A", "morning"), song("Grace", "G", "evening")),
      notes(
        song("Grace", "G", "morning"),
        song("Grace", "G", "evening"),
        song("Grace", "G", "night")
      ),
      // Taken off and put back, the evening is a new item in another key.
      notes(song("Grace", "G", "morning"), song("Grace", "D", "again")),
    ]).toStrictEqual([
      [null, "Now in A, was G"],
      ["Now in A, was G", null],
      [null, null, "Added"],
      [null, "Now in D, was G"],
    ]);
  });

  it("still reads what an older version saved about a repeated song", () => {
    const both = { Grace: { key: "A and G", title: "Grace", change: null } };
    const same = { Grace: { key: "G", title: "Grace", change: null } };
    expect([
      notesFor(both, "G", "A"),
      notesFor(both, "G", "B"),
      notesFor(same, "G", "G"),
    ]).toStrictEqual([
      [null, null],
      [null, "Now in B, was A"],
      [null, null],
    ]);
  });

  it("counts one practiced song as seen and leaves the others marked", () => {
    const start = [song("Grace", "G"), song("Mercy", "D"), song("Joy", "F")];
    const now = [song("Grace", "A"), song("Mercy", "E"), song("Hope", "C")];
    const practiced = seeOneSong(
      seeSongs(undefined, start, TUESDAY),
      now,
      "Grace item",
      FRIDAY
    );
    const later = seeSongs(practiced, now, SATURDAY);
    expect({
      practiced: itemChangeNote(song("Grace", "A"), practiced),
      later: now.map((item) => itemChangeNote(item, later)),
      removed: removedSongsNote(removedSongs(later)),
      count: changedSongCount(now, later),
    }).toStrictEqual({
      practiced: "Now in A, was G",
      later: [null, "Now in E, was D", "Added"],
      removed: "Joy was removed",
      count: 3,
    });
  });

  it("has every song to compare with after practicing just one", () => {
    const start = [song("Grace", "G"), song("Mercy", "D")];
    const now = [song("Grace", "G"), song("Mercy", "E")];
    const seen = seeSongs(
      seeOneSong(undefined, start, "Grace item", TUESDAY),
      now,
      FRIDAY
    );
    expect(now.map((item) => itemChangeNote(item, seen))).toStrictEqual([
      null,
      "Now in E, was D",
    ]);
  });

  it("doesn’t report the person’s own removal when a late read still lists it", () => {
    const start = [song("Grace", "G"), song("Mercy", "D")];
    const mine = [song("Grace", "G")];
    const known = knowOwnChange(
      seeSongs(undefined, start, TUESDAY),
      start,
      mine
    );
    const late = seeSongs(known, start, TUESDAY);
    const settled = seeSongs(late, mine, TUESDAY);
    const back = [...mine, song("Mercy", "D", "put back")];
    expect([
      start.map((item) => itemChangeNote(item, late)),
      removedSongsNote(removedSongs(settled)),
      back.map((item) => itemChangeNote(item, seeSongs(settled, back, FRIDAY))),
    ]).toStrictEqual([[null, null], null, [null, "Added"]]);
  });

  it("keeps someone else’s change to one service when the person changes the other", () => {
    const start = [
      song("Grace", "G", "morning"),
      song("Grace", "G", "evening"),
    ];
    const theirs = [
      song("Grace", "G", "morning"),
      song("Grace", "A", "evening"),
    ];
    const mine = [song("Grace", "D", "morning"), song("Grace", "A", "evening")];
    const seen = seeSongs(
      knowOwnChange(seeSongs(undefined, start, TUESDAY), theirs, mine),
      mine,
      FRIDAY
    );
    expect(mine.map((item) => itemChangeNote(item, seen))).toStrictEqual([
      null,
      "Now in A, was G",
    ]);
  });

  it("has nothing new to keep after the same look is saved and read again", () => {
    const items = [song("Grace", "G"), song("Mercy", null)];
    const later = [song("Grace", "A"), song("Hope", "E")];
    const first = seeSongs(undefined, items, TUESDAY);
    const changed = seeSongs(first, later, FRIDAY);

    expect([
      isSettled(first, items, TUESDAY),
      isSettled(changed, later, FRIDAY),
      isSettled(first, later, FRIDAY),
    ]).toStrictEqual([true, true, false]);
  });
});
