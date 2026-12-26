import {
  optionsInKey,
  parseSongList,
  songWritten,
} from "@pcobooster/planning-center-models/song-list-text";
import type {
  ArrangementOption,
  SongCatalogEntry,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const song = (id: string, title: string): SongCatalogEntry => ({
  id,
  title,
  author: "",
  themes: "",
  hidden: false,
  lastScheduledAt: null,
});

const arrangement = (
  id: string,
  keys: readonly string[],
  archived = false
): ArrangementOption => ({
  id,
  name: id,
  sequence: [],
  length: null,
  bpm: null,
  meter: null,
  archived,
  keys: keys.map((key) => ({
    id: `${id}-${key}`,
    name: "Default",
    startingKey: key,
    endingKey: key,
  })),
});

const options: SongOptionSet = {
  song: song("1", "Way Maker"),
  arrangements: [
    arrangement("old", ["Bb"], true),
    arrangement("acoustic", ["E", "G"]),
    arrangement("band", ["C", "G"]),
  ],
  layouts: [],
  currentLayout: null,
  suggestedArrangementId: "band",
  suggestedKeyId: "band-C",
  suggestedLayoutId: null,
  layoutMode: "unavailable",
};

describe(parseSongList, () => {
  it("reads a set from a text message", () => {
    expect(
      parseSongList(
        [
          "Sunday set:",
          "",
          "1. Way Maker (Leeland) - E",
          "2) Goodness of God in the key of Ab",
          "• 10,000 Reasons (G)",
          "- Who I Am",
          "Holy Spirit - Sarah https://youtu.be/abc",
        ].join("\n")
      )
    ).toStrictEqual([
      {
        text: "Way Maker (Leeland) - E",
        titles: ["Way Maker (Leeland)", "Way Maker"],
        key: "E",
      },
      {
        text: "Goodness of God in the key of Ab",
        titles: ["Goodness of God"],
        key: "Ab",
      },
      { text: "10,000 Reasons (G)", titles: ["10,000 Reasons"], key: "G" },
      { text: "Who I Am", titles: ["Who I Am"], key: null },
      {
        text: "Holy Spirit - Sarah",
        titles: ["Holy Spirit - Sarah", "Holy Spirit"],
        key: null,
      },
    ]);
  });

  it("leaves one title, and text too long for a set, to the search", () => {
    const answers = [
      "Way Maker",
      "Way Maker\n",
      Array.from({ length: 31 }, (_, index) => `Line ${index}`).join("\n"),
      "Way Maker\nBuild My Life",
    ].map((text) => parseSongList(text)?.length ?? null);
    expect(answers).toStrictEqual([null, null, null, 2]);
  });
});

describe(songWritten, () => {
  it("takes the first song with the words in its title", () => {
    const found = [song("1", "Gratitude"), song("2", "The Goodness of God")];
    expect(songWritten("goodness of god", found)?.id).toBe("2");
  });

  it("doesn’t guess from a theme or part of a word", () => {
    const found = [song("1", "Remembrance"), song("2", "Welcomed In")];
    expect(["Communion", "Welcome"].map((title) => songWritten(title, found)))
      // Nothing is better than the wrong song on a plan.
      .toStrictEqual([null, null]);
  });
});

describe(optionsInKey, () => {
  it("prefers the arrangement last used, then any other still in use", () => {
    const chosen = ["G", "E", "Bb"].map((key) => {
      const inKey = optionsInKey(options, key);
      return inKey === null
        ? null
        : [inKey.suggestedArrangementId, inKey.suggestedKeyId];
    });
    expect(chosen).toStrictEqual([
      ["band", "band-G"],
      ["acoustic", "acoustic-E"],
      null,
    ]);
  });
});
