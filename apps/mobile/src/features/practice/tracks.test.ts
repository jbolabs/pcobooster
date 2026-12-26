import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import { practiceTracks, shownTrack } from "./tracks";

const song: PlanItem = {
  id: "4",
  title: "Morning Light",
  itemType: "song",
  sequence: 4,
  servicePosition: "during",
  length: null,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: {
    id: "s1",
    title: "Morning Light",
    author: "",
    themes: "",
    lastScheduledAt: null,
  },
  arrangement: {
    id: "a1",
    name: "Default",
    sequence: [],
    length: null,
    archivedAt: null,
  },
  key: { id: "k1", name: "G", startingKey: "G", endingKey: null },
  layout: null,
};

const file = (name: string, overrides: Partial<PlanFile> = {}): PlanFile => ({
  id: name,
  name,
  filename: name,
  contentType: "",
  fileType: "",
  providerType: "AttachmentS3",
  size: 0,
  hasPreview: false,
  downloadable: true,
  streamable: true,
  ownerType: "Arrangement",
  ownerId: "a1",
  ...overrides,
});

describe(practiceTracks, () => {
  it("lists the song's recordings, then the full mix, then its parts", () => {
    const mix = { providerType: "AttachmentRehearsalMixV2" };
    const tracks = practiceTracks(
      [
        file("Keys: Organ", mix),
        file("Bass: Bass", mix),
        file("Original Mix", mix),
        file("Morning Light.mp3", { ownerType: "Song", ownerId: "s1" }),
        file("In G.m4a", { ownerType: "Key", ownerId: "k1" }),
        file("Lead sheet.pdf"),
        file("Other song.mp3", { ownerType: "Song", ownerId: "s2" }),
        file("Locked.mp3", { downloadable: false, streamable: false }),
      ],
      song
    );
    expect(tracks.map((track) => track.name)).toStrictEqual([
      "In G.m4a",
      "Morning Light.mp3",
      "Original Mix",
      "Bass: Bass",
      "Keys: Organ",
    ]);
  });

  it("puts the reader's own part first and another key after its kind", () => {
    const mix = { providerType: "AttachmentRehearsalMixV2" };
    const tracks = practiceTracks(
      [
        file("Original Mix", mix),
        file("Vocals: Alto", mix),
        file("Demo in Bb.mp3"),
        file("Morning Light - Alto.mp3"),
        file("Morning Light - Tenor.mp3"),
      ],
      song,
      new Set(["Vocals: Alto", "Morning Light - Alto.mp3"])
    );
    expect(tracks.map((track) => track.name)).toStrictEqual([
      "Morning Light - Alto.mp3",
      "Vocals: Alto",
      "Morning Light - Tenor.mp3",
      "Demo in Bb.mp3",
      "Original Mix",
    ]);
  });
});

describe(shownTrack, () => {
  const demo = file("Demo");
  const alto = file("Alto");

  it("keeps the recording in use when the reader's own part comes to the front", () => {
    expect(shownTrack([demo], null, null)?.name).toBe("Demo");
    expect(shownTrack([alto, demo], "Demo", null)?.name).toBe("Demo");
  });

  it("offers the part carried on from an earlier song, else the first", () => {
    expect(shownTrack([demo, alto], null, alto)?.name).toBe("Alto");
    expect(shownTrack([alto, demo], null, null)?.name).toBe("Alto");
  });
});
