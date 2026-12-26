import {
  voicePartOfAssignment,
  voicePartsOf,
} from "@pcobooster/planning-center-models/voice-part";
import { describe, expect, it } from "vitest";

const partsIn = (...names: string[]) => {
  const parts = voicePartsOf(names.map((name) => ({ id: name, name })));
  return names.map((name) => parts.get(name)?.join(" and ") ?? null);
};

describe(voicePartsOf, () => {
  it("reads short forms beside the song's other parts", () => {
    expect(
      partsIn(
        "Morning Light-alt.MP3",
        "MORNING LIGHT - Sop.mp3",
        "Morning Light-ten.MP3",
        "Morning Light-Bass.MP3",
        "Morning Light - SATB.pdf"
      )
    ).toStrictEqual(["alto", "soprano", "tenor", "bass", null]);
  });

  it("reads a part inside the name, whatever the track number", () => {
    expect(
      partsIn(
        "04 Morning_Light_tenor_rehearsal.mp3",
        "09 Morning_Light_alto_rehearsal.mp3"
      )
    ).toStrictEqual(["tenor", "alto"]);
  });

  it("reads several parts on one recording", () => {
    expect(partsIn("MORNING-SOP/BASS.MP3", "MORNING-TEN.MP3")).toStrictEqual([
      "soprano and bass",
      "tenor",
    ]);
  });

  it("reads a spelled out part, and a rehearsal mix's voices, alone", () => {
    expect(
      partsIn("Morning Light - Tenor.mp3", "Vocals: Alto 2", "Bass: Bass")
    ).toStrictEqual(["tenor", "alto", null]);
  });

  it("stays quiet when a word may not be a part", () => {
    expect(
      partsIn(
        "Ten Thousand Mornings.mp3",
        "Morning Light alt.mp3",
        "Monte Alto.mp3",
        "Morning Light - Alto Sax.pdf",
        "Morning Light - Tenor Sax.pdf"
      )
    ).toStrictEqual([null, null, null, null, null]);
  });

  it("tells the band's bass from the singers'", () => {
    expect(
      partsIn(
        "Morning_BASS.wav",
        "Morning_DRUMS.wav",
        "Morning-Bass.mp3",
        "Morning-Alt.mp3"
      )
    ).toStrictEqual([null, null, "bass", "alto"]);
  });
});

describe(voicePartOfAssignment, () => {
  it.each([
    ["Vocals · Alto - AM", "alto"],
    ["Choir · Bass", "bass"],
    ["Worship team · Soprano 2", "soprano"],
    ["Band · Bass", null],
    ["Band · Bass Guitar", null],
    ["Band · Tenor Sax", null],
    ["Vocals · Lead", null],
    ["Vocals · Alto/Tenor", null],
  ])("reads %s as %s", (assignment, part) => {
    expect(voicePartOfAssignment(assignment)).toBe(part);
  });
});
