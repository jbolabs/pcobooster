import { describe, expect, it } from "vitest";

import { movedSongItem } from "./new-song-item";

describe("moving a song to another plan", () => {
  it("keeps what was planned for it, even an archived arrangement and no key", () => {
    expect(
      movedSongItem({
        id: "item-1",
        title: "Goodness of God",
        itemType: "song",
        sequence: 4,
        servicePosition: "during",
        length: 300,
        description: "Start with pads",
        htmlDetails: "",
        customArrangementSequence: ["Verse 1", "Chorus"],
        song: {
          id: "song-9",
          title: "Goodness of God",
          author: "",
          themes: "",
          lastScheduledAt: null,
        },
        arrangement: {
          id: "arr-2",
          name: "Acoustic",
          sequence: [],
          length: 280,
          archivedAt: new Date("2026-01-01T00:00:00Z"),
        },
        key: null,
        layout: null,
      })
    ).toStrictEqual({
      title: "Goodness of God",
      description: "Start with pads",
      htmlDetails: "",
      songId: "song-9",
      arrangementId: "arr-2",
      keyId: null,
      selectedLayoutId: null,
      length: 300,
      customArrangementSequence: ["Verse 1", "Chorus"],
    });
  });
});
