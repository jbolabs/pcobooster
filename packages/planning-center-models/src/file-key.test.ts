import {
  keyInFileName,
  otherKeyInFileName,
} from "@pcobooster/planning-center-models/file-key";
import { describe, expect, it } from "vitest";

const keysOf = (names: readonly string[]) =>
  names.map((name) => [name, keyInFileName(name)?.name ?? null]);

const planned = (startingKey: string | null, endingKey: string | null) => ({
  startingKey,
  endingKey,
});

describe(keyInFileName, () => {
  it.each([
    ["Lead Sheet C", "C"],
    ["SAT Bb", "Bb"],
    ["Morning Light-A.pdf", "A"],
    ["Morning Light -F .pdf", "F"],
    ["Morning_Light_REVISED_- D.pdf", "D"],
    ["Morning Light (The Hollow Band) - D - PianoVocal (SATB).pdf", "D"],
    ["Morning Light Chord Chart in F#m.pdf", "F#m"],
    ["Morning Light in A", "A"],
    ["Original Mix (Eb)", "Eb"],
    ["Morning Light (Key of G) - TENOR.m4a", "G"],
    ["Chord Chart E.pdf", "E"],
    ["Morning Light - B♭.pdf", "Bb"],
    ["Morning Light \u2013 D.pdf", "D"],
    ["Morning Light\u2013D.pdf", "D"],
  ])("reads the key in %s", (name, key) => {
    expect(keyInFileName(name)?.name).toBe(key);
  });

  it("stays quiet when a letter may not be a key", () => {
    const names = [
      "Who I Am",
      "Part B.pdf",
      "Plan A",
      "Domnul E",
      "A - Morning Light.pdf",
      "E-AICI - TEN.MP3",
      "Morning Light-Violin-I.pdf",
      "Morning Light (Live).mp3",
      "Morning Light.pdf",
    ];
    expect(keysOf(names)).toStrictEqual(names.map((name) => [name, null]));
  });

  it("stays quiet about more than one key, a capo and horn parts", () => {
    const names = [
      "Morning Light Am-Bm.pdf",
      "Morning Light Am\u2013Bm.pdf",
      "Morning Light - D - E.pdf",
      "Morning Light (C) in G.pdf",
      "Chords capo 3 - G.pdf",
      "Trumpet - Bb.pdf",
      "Alto Sax (Eb).pdf",
    ];
    expect(keysOf(names)).toStrictEqual(names.map((name) => [name, null]));
  });
});

describe(otherKeyInFileName, () => {
  it("names the file's key only when the song is planned in another", () => {
    expect([
      otherKeyInFileName("Lead Sheet Bb", planned("C", null)),
      otherKeyInFileName("Lead Sheet C", planned("C", null)),
      otherKeyInFileName("Lead Sheet", planned("C", null)),
      otherKeyInFileName("Lead Sheet Bb", planned(null, null)),
      otherKeyInFileName("Lead Sheet Bb", null),
    ]).toStrictEqual(["Bb", null, null, null, null]);
  });

  it("accepts either key of a song that changes, and other names for one key", () => {
    expect([
      otherKeyInFileName("Lead Sheet D", planned("C", "D")),
      otherKeyInFileName("Lead Sheet C#", planned("Db", null)),
      otherKeyInFileName("Lead Sheet C", planned("Am", null)),
      otherKeyInFileName("Lead Sheet D", planned("Dm", null)),
      otherKeyInFileName("Lead Sheet G", planned("C", "D")),
    ]).toStrictEqual([null, null, null, null, "G"]);
  });
});
