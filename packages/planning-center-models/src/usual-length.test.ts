import type { PlanItem } from "@pcobooster/planning-center-models/types";
import {
  isOffUsualLength,
  likelyServiceLength,
  plansForUsualLength,
  usualLength,
} from "@pcobooster/planning-center-models/usual-length";
import { describe, expect, it } from "vitest";

const item = (fields: Partial<PlanItem>): PlanItem => ({
  id: "i1",
  title: "Welcome",
  itemType: "item",
  sequence: 1,
  servicePosition: "during",
  length: 120,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: null,
  arrangement: null,
  key: null,
  layout: null,
  ...fields,
});

const song = (id: string, title: string): PlanItem["song"] => ({
  id,
  title,
  author: "Ada Finch",
  themes: "",
  lastScheduledAt: null,
});

const plan = (id: string, sortDate?: string) => ({
  id,
  title: id,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  sortDate: sortDate === undefined ? undefined : new Date(sortDate),
});

describe("how long an item usually runs", () => {
  it("averages every recorded run of the same song, to five seconds", () => {
    const planned = item({ title: "Lantern", song: song("s1", "Lantern") });
    expect(
      usualLength(planned, [
        [
          item({
            title: "Closer",
            song: planned.song,
            liveLengths: [331, 340],
          }),
        ],
        [
          item({
            title: "Lantern",
            song: song("s2", "Lantern"),
            liveLengths: [90],
          }),
        ],
        [item({ title: "Lantern", song: planned.song, liveLengths: [322] })],
      ])
    ).toBe(330);
  });

  it("matches anything else by its title", () => {
    const past = [
      item({ title: "sermon ", liveLengths: [2400] }),
      item({ title: "Sermon", itemType: "header", liveLengths: [5] }),
    ];
    expect(usualLength(item({ title: "Sermon" }), [past])).toBe(2400);
    expect(usualLength(item({ title: "Prayer" }), [past])).toBeNull();
    expect(
      usualLength(item({ title: "" }), [
        [item({ title: "", liveLengths: [9] })],
      ])
    ).toBeNull();
  });
});

describe("which plans show how long things run", () => {
  it("takes the last four before today at the church, latest first", () => {
    const plans = plansForUsualLength(
      [
        plan("five weeks ago", "2026-02-01T18:00:00Z"),
        plan("last night", "2026-03-08T03:00:00Z"),
        plan("this morning", "2026-03-08T17:00:00Z"),
        plan("undated"),
        plan("three weeks ago", "2026-02-15T18:00:00Z"),
        plan("four weeks ago", "2026-02-08T18:00:00Z"),
        plan("last week", "2026-03-01T18:00:00Z"),
      ],
      "2026-03-08",
      "America/Los_Angeles"
    );
    expect(plans.map(({ id }) => id)).toStrictEqual([
      "last night",
      "last week",
      "three weeks ago",
      "four weeks ago",
    ]);
  });
});

describe("a planned length against the usual one", () => {
  it("is off from fifteen seconds either way, or when nothing is planned", () => {
    expect(isOffUsualLength(300, 315)).toBeTruthy();
    expect(isOffUsualLength(300, 285)).toBeTruthy();
    expect(isOffUsualLength(300, 310)).toBeFalsy();
    expect(isOffUsualLength(null, 60)).toBeTruthy();
  });
});

const sermon = (length: number, liveLengths?: number[]) =>
  item({ title: "Sermon", length, liveLengths });

describe("how long a service will likely run", () => {
  it("takes each item's usual length, and the planned one where there is none", () => {
    const runSheet = [
      item({ title: "Message", itemType: "header", length: null }),
      item({ title: "Countdown", servicePosition: "pre", length: 300 }),
      item({ title: "Prayer", length: 120 }),
      sermon(1920),
    ];
    const past = [
      [
        item({
          title: "Countdown",
          servicePosition: "pre",
          liveLengths: [900],
        }),
        sermon(1920, [2300, 2360]),
      ],
    ];
    expect(likelyServiceLength(runSheet, past)).toBe(2450);
    const withSpare = [
      ...runSheet,
      item({ title: "Backup", itemType: "header", sequence: 2 }),
      item({ id: "i2", title: "Extra", sequence: 3, length: 600 }),
    ];
    expect(likelyServiceLength(withSpare, past)).toBe(2450);
  });

  it("says nothing when it's within a minute of the plan", () => {
    expect(
      likelyServiceLength([sermon(1920)], [[sermon(1920, [1970])]])
    ).toBeNull();
    expect(likelyServiceLength([sermon(1920)], [[sermon(1920, [1860])]])).toBe(
      1860
    );
  });
});
