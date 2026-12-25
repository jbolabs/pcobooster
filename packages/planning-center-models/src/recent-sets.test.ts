import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import {
  setsAhead,
  setWindows,
  songsOnOtherSets,
  songsSung,
  splitSets,
} from "./recent-sets";

const undated = (id: string) => ({
  id,
  title: id,
  createdAt: new Date("2026-01-01T00:00:00Z"),
});

const plan = (id: string, sortDate: string) => ({
  ...undated(id),
  sortDate: new Date(sortDate),
});

const songItem = (songId: string): PlanItem => ({
  id: `item-${songId}`,
  title: songId,
  itemType: "song",
  sequence: 1,
  servicePosition: "during",
  length: null,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: {
    id: songId,
    title: songId,
    author: "",
    themes: "",
    lastScheduledAt: null,
  },
  arrangement: null,
  key: null,
  layout: null,
});

const orderRow = (
  sequence: number,
  title: string,
  itemType: PlanItem["itemType"] = "song"
): PlanItem => ({
  ...songItem(title),
  id: `row-${sequence}`,
  itemType,
  sequence,
  ...(itemType === "song" ? { length: 300 } : { song: null }),
});

describe("recent sets", () => {
  it("reads two weeks ahead and 30 days at a time behind", () => {
    expect(setWindows("2026-03-10", 2)).toStrictEqual([
      { startDay: "2026-03-10", days: "14" },
      { startDay: "2026-02-08", days: "30" },
      { startDay: "2026-01-09", days: "30" },
    ]);
  });

  it("reads a further month ahead when asked", () => {
    expect(setWindows("2026-03-10", 1, { monthAfter: true })).toStrictEqual([
      { startDay: "2026-03-10", days: "14" },
      { startDay: "2026-03-24", days: "30" },
      { startDay: "2026-02-08", days: "30" },
    ]);
  });

  it("shows the next six sets to choose songs for", () => {
    const sundays = [1, 8, 15, 22, 29].map((day) =>
      plan(`Mar ${day}`, `2026-03-${String(day).padStart(2, "0")}T18:00:00Z`)
    );
    const april = [5, 12].map((day) =>
      plan(`Apr ${day}`, `2026-04-${String(day).padStart(2, "0")}T17:00:00Z`)
    );
    expect(
      setsAhead(
        [...sundays, ...april],
        "2026-03-01",
        "America/Los_Angeles"
      ).map(({ id }) => id)
    ).toStrictEqual(["Mar 1", "Mar 8", "Mar 15", "Mar 22", "Mar 29", "Apr 5"]);
  });

  it("keeps every set of the next two weeks when there are more than six", () => {
    const daily = [1, 2, 3, 4, 5, 6, 7, 14, 15].map((day) =>
      plan(`Mar ${day}`, `2026-03-${String(day).padStart(2, "0")}T18:00:00Z`)
    );
    expect(
      setsAhead(daily, "2026-03-01", "America/Los_Angeles").map(({ id }) => id)
    ).toStrictEqual([
      "Mar 1",
      "Mar 2",
      "Mar 3",
      "Mar 4",
      "Mar 5",
      "Mar 6",
      "Mar 7",
      "Mar 14",
    ]);
  });

  it("says which other set has a song, the nearest one when several do", () => {
    const first = plan("first", "2026-03-01T18:00:00Z");
    const second = plan("second", "2026-03-08T17:00:00Z");
    const fourth = plan("fourth", "2026-03-22T17:00:00Z");
    const found = songsOnOtherSets(
      [
        { plan: first, items: [songItem("kindle"), songItem("harbor")] },
        { plan: second, items: [songItem("mercy")] },
        { plan: fourth, items: [songItem("kindle")] },
      ],
      second
    );
    expect(found).toStrictEqual(
      new Map([
        ["harbor", new Date("2026-03-01T18:00:00Z")],
        ["kindle", new Date("2026-03-01T18:00:00Z")],
      ])
    );
  });

  it("lists the soonest set first ahead of today, and the latest first behind it", () => {
    const { upcoming, past } = splitSets(
      [
        plan("next week", "2026-03-15T17:00:00Z"),
        plan("two weeks ago", "2026-02-22T18:00:00Z"),
        plan("in two weeks", "2026-03-22T17:00:00Z"),
        plan("last week", "2026-03-01T18:00:00Z"),
        undated("undated"),
      ],
      "2026-03-08",
      "America/Los_Angeles"
    );
    expect(upcoming.map(({ id }) => id)).toStrictEqual([
      "next week",
      "in two weeks",
    ]);
    expect(past.map(({ id }) => id)).toStrictEqual([
      "last week",
      "two weeks ago",
    ]);
  });

  it("keeps tonight's service ahead when its UTC day is already tomorrow", () => {
    const { upcoming, past } = splitSets(
      [
        plan("tonight", "2026-03-08T02:30:00Z"),
        plan("last night", "2026-03-07T03:30:00Z"),
      ],
      "2026-03-07",
      "America/Los_Angeles"
    );
    expect(upcoming.map(({ id }) => id)).toStrictEqual(["tonight"]);
    expect(past.map(({ id }) => id)).toStrictEqual(["last night"]);
  });

  it("lists what a set sang once each, without its warm-up and backups", () => {
    const set = [
      { ...orderRow(1, "Vocal warm-up"), length: 0 },
      orderRow(2, "Morning", "header"),
      orderRow(4, "Second"),
      orderRow(3, "First"),
      orderRow(5, "Evening", "header"),
      orderRow(6, "First"),
      orderRow(7, "Last"),
      orderRow(8, "Backup", "header"),
      orderRow(9, "Just in case"),
    ];
    expect(songsSung(set).map(({ id, title }) => [id, title])).toStrictEqual([
      ["row-3", "First"],
      ["row-4", "Second"],
      ["row-7", "Last"],
    ]);
  });
});
