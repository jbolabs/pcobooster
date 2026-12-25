import { describe, expect, it } from "vitest";

import {
  nextPlans,
  songAgainNote,
  songsToLearn,
  wasPlayedBefore,
} from "./songs-to-learn";
import type { PlanItem } from "./types";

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
    key: { id: "key", name: "", startingKey, endingKey: startingKey },
  });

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
