import { describe, expect, it } from "vitest";

import { seeSongs, songChangeNote } from "./seen-songs";
import {
  itemsToLearn,
  listsEverySong,
  nextPlans,
  ownSongNote,
  pastSongNote,
  removedToLearn,
  songAgainNote,
  songsToLearn,
  wasPlayedBefore,
} from "./songs-to-learn";
import type { PlanItem, PlanTime } from "./types";

const ZONE = "America/Los_Angeles";
/** Sunday morning, the same Sunday late evening (already Monday in UTC), and the next Sunday. */
const SUNDAY = new Date("2026-01-04T18:00:00Z");
const SUNDAY_NIGHT = new Date("2026-01-05T04:00:00Z");
const NEXT_SUNDAY = new Date("2026-01-11T18:00:00Z");

const item = (overrides: Partial<PlanItem>): PlanItem => ({
  id: "item",
  title: "Welcome",
  itemType: "item",
  sequence: 1,
  servicePosition: "during",
  length: null,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: null,
  arrangement: null,
  key: null,
  layout: null,
  ...overrides,
});

const song = (id: string, startingKey: string | null): PlanItem =>
  item({
    title: `Song ${id}`,
    itemType: "song",
    song: {
      id,
      title: `Song ${id}`,
      author: "",
      themes: "",
      lastScheduledAt: null,
    },
    key: {
      id: `key-${startingKey ?? "none"}`,
      name: "",
      startingKey,
      endingKey: startingKey,
    },
  });

const at = (id: string, planItem: PlanItem) => ({ ...planItem, id });

const summary = (plans: Parameters<typeof songsToLearn>[0]) =>
  songsToLearn(plans, ZONE).map(({ dayKey, songs }) => ({
    dayKey,
    songs: songs.map((listed) =>
      [
        listed.title,
        listed.keys.join("/"),
        songAgainNote(listed, (date) => date.toISOString().slice(5, 10)),
      ]
        .filter((part) => part !== null && part !== "")
        .join(" | ")
    ),
  }));

const entry = (planId: string, day: number) => ({
  serviceTypeId: "1",
  planId,
  sortDate: new Date(Date.UTC(2026, 0, day)),
  serviceTimes: [],
});

const service = (startsAt: Date): PlanTime => ({
  id: startsAt.toISOString(),
  name: "",
  startsAt,
  endsAt: null,
  timeType: "service",
  teamReminders: [],
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});

describe("songs to learn", () => {
  it("takes the four soonest plans, each once", () => {
    expect(
      nextPlans([
        entry("c", 18),
        entry("a", 4),
        entry("a", 4),
        entry("e", 30),
        entry("b", 11),
        entry("d", 25),
      ]).map(({ planId }) => planId)
    ).toStrictEqual(["a", "b", "c", "d"]);
  });

  it("leaves out the songs of a service the person isn’t at, and the warm-up", () => {
    const order = [
      { ...song("scales", null), key: null },
      item({ id: "am", title: "Morning Service", itemType: "header" }),
      song("1", "G"),
      item({ id: "pm", title: "Evening Service", itemType: "header" }),
      song("2", "D"),
    ].map((entryItem, sequence) => ({
      ...entryItem,
      id: `${entryItem.id}-${String(sequence)}`,
      sequence,
    }));
    const songsAt = (...serviceTimes: Date[]) =>
      itemsToLearn({ serviceTimes }, order, [
        service(SUNDAY),
        service(SUNDAY_NIGHT),
      ])
        .filter(({ itemType }) => itemType === "song")
        .map(({ title }) => title);
    expect([
      songsAt(SUNDAY_NIGHT),
      songsAt(SUNDAY, SUNDAY_NIGHT),
      songsAt(),
    ]).toStrictEqual([["Song 2"], ["Song 1", "Song 2"], ["Song 1", "Song 2"]]);

    // A song taken off may have been the other service's.
    const seen = {
      "9": {
        key: "G",
        title: "Song 9",
        removedOn: "2026-01-02",
        change: null,
      },
    };
    const removedAt = (times: PlanTime[], ...serviceTimes: Date[]) =>
      removedToLearn({ serviceTimes }, order, times, seen).map(
        ({ title }) => title
      );
    const both = [service(SUNDAY), service(SUNDAY_NIGHT)];
    expect([
      removedAt(both, SUNDAY_NIGHT),
      removedAt(both, SUNDAY, SUNDAY_NIGHT),
      removedAt([service(SUNDAY)], SUNDAY),
    ]).toStrictEqual([[], ["Song 9"], ["Song 9"]]);
  });

  it("keeps every service someone with two positions is at", () => {
    const plan = entry("a", 4);
    const times = (...entries: Date[][]) =>
      nextPlans(entries.map((serviceTimes) => ({ ...plan, serviceTimes }))).map(
        ({ serviceTimes }) => serviceTimes
      );
    expect([
      times([SUNDAY], [SUNDAY_NIGHT]),
      times([SUNDAY], [], [SUNDAY]),
    ]).toStrictEqual([[[SUNDAY, SUNDAY_NIGHT]], [[]]]);
  });

  it("lists a song once, under the first day it is needed", () => {
    expect(
      summary([
        { sortDate: NEXT_SUNDAY, items: [song("1", "G"), song("3", "D")] },
        { sortDate: SUNDAY, items: [item({}), song("2", "E"), song("1", "G")] },
      ])
    ).toStrictEqual([
      {
        dayKey: "2026-01-04",
        songs: ["Song 2 | E", "Song 1 | G | Also 01-11"],
      },
      { dayKey: "2026-01-11", songs: ["Song 3 | D"] },
    ]);
  });

  it("says the key of a later day when it changes", () => {
    expect(
      summary([
        { sortDate: SUNDAY, items: [song("1", "G")] },
        { sortDate: NEXT_SUNDAY, items: [song("1", "A")] },
      ])
    ).toStrictEqual([
      { dayKey: "2026-01-04", songs: ["Song 1 | G | Also 01-11 in A"] },
    ]);
  });

  it("says which later day’s key changed since the last look, even to the same key", () => {
    const before = { "1": { key: "G", change: null } };
    const later = [song("1", "A")];
    expect(
      summary([
        { sortDate: SUNDAY, items: [song("1", "A")] },
        {
          sortDate: NEXT_SUNDAY,
          items: later,
          seen: seeSongs(before, later, "2026-01-02"),
        },
      ])
    ).toStrictEqual([
      { dayKey: "2026-01-04", songs: ["Song 1 | A | Also 01-11 in A (was G)"] },
    ]);
  });

  it("tells about the service that changed when a day has two", () => {
    const evening = [song("1", "A")];
    const [day] = songsToLearn(
      [
        {
          sortDate: SUNDAY,
          items: [song("1", "G")],
          seen: seeSongs(undefined, [song("1", "G")], "2026-01-02"),
        },
        {
          sortDate: SUNDAY_NIGHT,
          items: evening,
          seen: seeSongs(
            { "1": { key: "G", change: null } },
            evening,
            "2026-01-02"
          ),
        },
      ],
      ZONE
    );

    expect(songChangeNote(day?.songs[0]?.seen)).toBe("Now in A, was G");
  });

  it("knows whether the days in view hold all of a plan’s songs", () => {
    const first = [song("1", "G")];
    const second = [song("1", "G"), song("2", "D")];
    const [sunday] = songsToLearn(
      [
        { sortDate: SUNDAY, items: first },
        { sortDate: NEXT_SUNDAY, items: second },
      ],
      ZONE
    );
    const inView = sunday === undefined ? [] : [sunday];
    expect([
      listsEverySong(inView, first),
      listsEverySong(inView, second),
    ]).toStrictEqual([true, false]);
  });

  it("says which songs came off a day, unless another service that day has them", () => {
    const removed = [
      { ref: "1", title: "Song 1" },
      { ref: "2", title: "Song 2" },
    ];
    const days = songsToLearn(
      [
        { sortDate: NEXT_SUNDAY, items: [], removed },
        { sortDate: SUNDAY, items: [song("3", "D")], removed },
        { sortDate: SUNDAY_NIGHT, items: [song("2", "C")] },
      ],
      ZONE
    );
    expect(
      days.map((day) => [day.dayKey, day.removed.map(({ title }) => title)])
    ).toStrictEqual([
      ["2026-01-04", ["Song 1"]],
      ["2026-01-11", ["Song 1", "Song 2"]],
    ]);
    // The next Sunday's removals are folded away, so that plan hasn't been seen yet.
    expect([
      listsEverySong(days, [], removed),
      listsEverySong(days.slice(0, 1), [], [{ ref: "9", title: "Song 9" }]),
    ]).toStrictEqual([true, false]);
  });

  it("puts a day’s backups last and says where a later day differs", () => {
    const backup = (id: string) =>
      at(id, item({ itemType: "header", title: "Backup" }));
    const days = songsToLearn(
      [
        {
          sortDate: SUNDAY,
          items: [
            at("a", song("1", "G")),
            backup("b"),
            at("c", song("2", "C")),
            at("d", song("3", "D")),
          ],
        },
        // The night has one of them in its set.
        { sortDate: SUNDAY_NIGHT, items: [at("e", song("3", "D"))] },
        {
          sortDate: NEXT_SUNDAY,
          items: [
            at("f", song("2", "C")),
            backup("g"),
            at("h", song("1", "G")),
          ],
        },
      ],
      ZONE
    );
    expect(
      days.flatMap(({ songs }) =>
        songs.map((listed) => [
          listed.title,
          listed.isBackup,
          songAgainNote(listed, (date) => date.toISOString().slice(5, 10)),
        ])
      )
    ).toStrictEqual([
      ["Song 1", false, "Also 01-11 as a backup"],
      ["Song 3", false, null],
      ["Song 2", true, "Also 01-11 in the set"],
    ]);
  });

  it("opens a song in the key of the first day it is needed", () => {
    const [day] = songsToLearn(
      [
        { sortDate: NEXT_SUNDAY, items: [song("1", "A")] },
        { sortDate: SUNDAY, items: [song("1", "G")] },
      ],
      ZONE
    );

    expect(day?.songs[0]?.keyId).toBe("key-G");
  });

  it("joins services on one congregation day, with both keys if they differ", () => {
    expect(
      summary([
        { sortDate: SUNDAY, items: [song("1", "G"), song("2", "C")] },
        { sortDate: SUNDAY_NIGHT, items: [song("1", "A"), song("2", "C")] },
      ])
    ).toStrictEqual([
      { dayKey: "2026-01-04", songs: ["Song 1 | G/A", "Song 2 | C"] },
    ]);
  });

  it("keeps songs with no key, and ones that aren’t in the library", () => {
    const typed = item({ title: "Happy Birthday", itemType: "song" });
    expect(
      summary([
        { sortDate: SUNDAY, items: [song("1", null), typed] },
        { sortDate: NEXT_SUNDAY, items: [song("1", null), typed] },
      ])
    ).toStrictEqual([
      {
        dayKey: "2026-01-04",
        songs: ["Song 1 | Also 01-11", "Happy Birthday | Also 01-11"],
      },
    ]);
  });

  it("counts only days before today as played", () => {
    // Late Sunday evening is Monday in UTC, and still today in Los Angeles.
    const coming = [{ sortDate: NEXT_SUNDAY }, { sortDate: SUNDAY_NIGHT }];
    const lastYear = { sortDate: new Date("2025-06-01T17:00:00Z") };
    expect({
      onlyComing: wasPlayedBefore(coming, "2026-01-04", ZONE),
      lastYear: wasPlayedBefore([...coming, lastYear], "2026-01-04", ZONE),
    }).toStrictEqual({ onlyComing: false, lastYear: true });
  });
});

const past = (planId: string | null, day: string, startingKey = "G") => ({
  planId,
  sortDate: new Date(`${day}T18:00:00Z`),
  startingKey,
});
const on = (
  planId: string,
  teamName = "Band",
  status: "confirmed" | "pending" = "confirmed"
) => ({ planId, teamName, status });

describe("what a song is to the person", () => {
  const TODAY = "2026-01-02";
  const noteOf = (
    keys: string[],
    entries: ReturnType<typeof past>[],
    plans: ReturnType<typeof on>[],
    truncated = false
  ) =>
    ownSongNote(
      { keys },
      { entries, truncated },
      { plans: [on("next"), ...plans], aheadPlanIds: new Set(["next"]) },
      TODAY,
      ZONE,
      (date) => date.toISOString().slice(5, 10)
    );
  const NEW = "Your first time in a year";

  it("says a song is new to someone who wasn’t on when the church played it", () => {
    expect(noteOf(["A"], [past("oct", "2025-10-05")], [on("may")])).toBe(NEW);
  });

  it("says the key they last did it in when that differs", () => {
    expect([
      noteOf(
        ["A"],
        [past("may", "2025-05-04", "E"), past("oct", "2025-10-05", "G")],
        [on("oct"), on("may")]
      ),
      noteOf(["Bb"], [past("oct", "2025-10-05", "A#")], [on("oct")]),
      noteOf(["G to A"], [past("oct", "2025-10-05", "G")], [on("oct")]),
    ]).toStrictEqual(["You last did this in G, 10-05", null, null]);
  });

  it("waits for the person’s own past only when the church has sung the song", () => {
    const noteBeforeOwn = (entries: ReturnType<typeof past>[]) =>
      pastSongNote(
        { keys: ["A"] },
        { entries, truncated: false },
        null,
        TODAY,
        ZONE,
        (date) => date.toISOString()
      );
    expect([
      noteBeforeOwn([]),
      noteBeforeOwn([past("oct", "2025-10-05")]),
    ]).toStrictEqual(["Not sung in the past year", null]);
  });

  it("takes only a yes, on a team they are on now, as having done it", () => {
    const history = [past("oct", "2025-10-05")];
    expect([
      noteOf(["A"], history, [on("oct", "Sound")]),
      noteOf(["A"], history, [on("oct", "Band", "pending")]),
      noteOf(["A"], history, [on("oct", "Sound"), on("oct")]),
    ]).toStrictEqual([null, null, "You last did this in G, 10-05"]);
  });

  it("says nothing it can’t know", () => {
    const october = past("oct", "2025-10-05");
    expect({
      neverServed: noteOf(["A"], [october], []),
      moreHistoryUnread: noteOf(["A"], [october], [on("may")], true),
      planUnknown: noteOf(["A"], [past(null, "2025-10-05")], [on("may")]),
      onlyAhead: noteOf(["A"], [past("jan", "2026-01-04")], [on("may")]),
      known: noteOf(["A"], [october], [on("may")]),
    }).toStrictEqual({
      neverServed: null,
      moreHistoryUnread: null,
      planUnknown: null,
      onlyAhead: null,
      known: NEW,
    });
  });
});
