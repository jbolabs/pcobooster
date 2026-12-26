import {
  plannedSongOf,
  suggestedPlannedSong,
} from "@pcobooster/planning-center-models/planned-song";
import type {
  PlanItem,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const mercyRoad = {
  id: "mercy",
  title: "Mercy Road",
  author: "June Alder",
  themes: "",
  hidden: false,
  lastScheduledAt: null,
};
const keyOfA = { id: "a", name: "A", startingKey: "A", endingKey: null };
const keyOfG = { id: "g", name: "G", startingKey: "G", endingKey: null };
const arrangement = (id: string, length: number) => ({
  id,
  name: id,
  sequence: ["Verse 1", "Chorus 1"],
  length,
  bpm: 72,
  meter: "4/4",
  archived: false,
  keys: [keyOfG, keyOfA],
});
const options: SongOptionSet = {
  song: mercyRoad,
  arrangements: [arrangement("acoustic", 200), arrangement("full", 310)],
  layouts: [],
  currentLayout: null,
  suggestedArrangementId: "full",
  suggestedKeyId: "a",
  suggestedLayoutId: null,
  layoutMode: "unavailable",
};

describe(suggestedPlannedSong, () => {
  it("takes the arrangement and key the song was last used with", () => {
    expect(suggestedPlannedSong(mercyRoad, options)).toMatchObject({
      title: "Mercy Road",
      arrangement: { id: "full", archivedAt: null },
      key: { name: "A" },
      length: 310,
      customArrangementSequence: [],
    });
  });

  it("knows only the song until its options load", () => {
    expect(suggestedPlannedSong(mercyRoad, null)).toMatchObject({
      title: "Mercy Road",
      song: { id: "mercy" },
      arrangement: null,
      key: null,
      length: null,
    });
  });
});

describe(plannedSongOf, () => {
  const item: PlanItem = {
    id: "item-1",
    title: "Mercy Road",
    itemType: "song",
    sequence: 3,
    servicePosition: "during",
    length: 290,
    description: "Start with pads",
    htmlDetails: "",
    customArrangementSequence: ["Chorus 1"],
    song: mercyRoad,
    arrangement: null,
    key: keyOfG,
    layout: null,
  };

  it("keeps what belongs to the item out of it", () => {
    expect(plannedSongOf(item)).toStrictEqual({
      title: "Mercy Road",
      song: mercyRoad,
      arrangement: null,
      key: keyOfG,
      layout: null,
      length: 290,
      customArrangementSequence: ["Chorus 1"],
    });
  });

  it("has nothing for an item without a song", () => {
    expect([
      plannedSongOf({ ...item, song: null }),
      plannedSongOf(item)?.title,
    ]).toStrictEqual([null, "Mercy Road"]);
  });
});
