import { setListText } from "@pcobooster/planning-center-models/set-list-text";
import { parseSongList } from "@pcobooster/planning-center-models/song-list-text";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const row = (title: string, fields: Partial<PlanItem> = {}): PlanItem => ({
  id: title,
  title,
  itemType: "item",
  sequence: 0,
  servicePosition: "during",
  length: 300,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: null,
  arrangement: null,
  key: null,
  layout: null,
  ...fields,
});
const header = (title: string) => row(title, { itemType: "header" });
const song = (title: string, key: string | null = null) =>
  row(title, {
    itemType: "song",
    key:
      key === null
        ? null
        : { id: key, name: "", startingKey: key, endingKey: key },
  });
const order = (...items: PlanItem[]) =>
  items.map((item, index) => ({ ...item, sequence: index + 1 }));

describe(setListText, () => {
  it("lists the songs with their keys, and those in reserve last", () => {
    const items = order(
      header("Worship"),
      song("Mercy Road", "F"),
      row("Welcome"),
      song("Lantern Hill"),
      header("Backup"),
      song("Wide Open Sky", "Bb")
    );
    expect(setListText("Sun, Jan 10", [{ time: null, items }])).toBe(
      "Sun, Jan 10:\n1. Mercy Road (F)\n2. Lantern Hill\nBackup: Wide Open Sky (Bb)"
    );
  });

  it("leaves out the warm-up", () => {
    const items = order(
      { ...song("Vocal warm-up"), length: 0 },
      song("Mercy Road", "F"),
      song("Lantern Hill", "D")
    );
    expect(setListText(null, [{ time: null, items }])).toBe(
      "1. Mercy Road (F)\n2. Lantern Hill (D)"
    );
  });

  it("gives each service its own list only when they differ", () => {
    const early = { time: "9:00 AM", items: order(song("Mercy Road", "F")) };
    const same = { time: "11:00 AM", items: order(song("Mercy Road", "F")) };
    const other = { time: "11:00 AM", items: order(song("Lantern Hill")) };
    expect(setListText("Sun, Jan 10", [early, same])).toBe(
      "Sun, Jan 10:\n1. Mercy Road (F)"
    );
    expect(setListText("Sun, Jan 10", [early, other])).toBe(
      "Sun, Jan 10, 9:00 AM:\n1. Mercy Road (F)\n\nSun, Jan 10, 11:00 AM:\n1. Lantern Hill"
    );
  });

  it("can be pasted back as a song list", () => {
    const items = order(song("Mercy Road", "F"), song("Lantern Hill", "Bb"));
    const pasted = parseSongList(
      setListText("Sun, Jan 10", [{ time: null, items }])
    );
    expect(pasted?.map(({ titles, key }) => [titles[0], key])).toStrictEqual([
      ["Mercy Road", "F"],
      ["Lantern Hill", "Bb"],
    ]);
  });
});
