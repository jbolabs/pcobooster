import {
  noteCategories,
  notesFor,
  ranLabel,
  ranLength,
  serviceRanLength,
  usualLength,
  withNote,
} from "@pcobooster/planning-center-models/plan-item-cues";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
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

const sound = { id: "n1", category: "Sound", content: "Mute stage" };
const lights = { id: "n2", category: "Lights", content: "House up" };

describe("team notes", () => {
  it("lists each team once, in the order the plan uses them", () => {
    expect(
      noteCategories([
        item({ notes: [sound] }),
        item({}),
        item({ notes: [lights, { ...sound, id: "n3" }] }),
      ])
    ).toStrictEqual(["Sound", "Lights"]);
  });

  it("narrows an item's notes to one team", () => {
    const both = item({ notes: [sound, lights] });
    expect(notesFor(both, "Lights")).toStrictEqual([lights]);
    expect(notesFor(both, null)).toStrictEqual([sound, lights]);
  });
});

describe("how long things ran", () => {
  it("averages an item's services and lists each one", () => {
    const twice = item({ liveLengths: [250, 272] });
    expect(ranLength(twice)).toBe(261);
    expect(ranLabel(twice)).toBe("4:10 and 4:32");
    expect(ranLabel(item({ liveLengths: [] }))).toBeNull();
  });

  it("totals the service, leaving out headers and items around it", () => {
    expect(
      serviceRanLength([
        item({ itemType: "header", length: null }),
        item({ servicePosition: "pre", length: 600 }),
        item({ liveLengths: [130] }),
        item({ length: null }),
        item({ liveLengths: [300, 320] }),
      ])
    ).toBe(440);
  });

  it("gives no total when a planned item wasn't recorded", () => {
    expect(
      serviceRanLength([item({ liveLengths: [130] }), item({ length: 300 })])
    ).toBeNull();
  });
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

describe("setting a team's note", () => {
  it("adds a first note after the others", () => {
    expect(withNote(item({ notes: [sound] }), lights).notes).toStrictEqual([
      sound,
      lights,
    ]);
    expect(withNote(item({}), lights).notes).toStrictEqual([lights]);
  });

  it("changes the team's note in place and keeps its id", () => {
    const changed = { id: "new", category: "Sound", content: "Mics up" };
    expect(
      withNote(item({ notes: [sound, lights] }), changed).notes
    ).toStrictEqual([
      { id: "n1", category: "Sound", content: "Mics up" },
      lights,
    ]);
  });

  it("removes the note when its text is empty", () => {
    expect(
      withNote(item({ notes: [sound, lights] }), { ...sound, content: "" })
        .notes
    ).toStrictEqual([lights]);
  });
});
