import { describe, expect, it } from "vitest";

import { decodeInstrument } from "./instrument";
import { capoChoices, instrumentChoices, otherKeys } from "./key-choices";

describe("keys and capos to play a song in", () => {
  it("offers the keys the arrangement lacks, in the song's mode", () => {
    expect(otherKeys("G", ["G", "A#", null])).toStrictEqual([
      "C",
      "Db",
      "D",
      "Eb",
      "E",
      "F",
      "F#",
      "Ab",
      "A",
      "B",
    ]);
    expect(otherKeys("Em", ["Em"])).toContain("Am");
    expect(otherKeys(null, ["G"])).toHaveLength(0);
  });

  it("names the shapes each fret plays", () => {
    const choices = capoChoices("Bb");
    expect(choices[0]).toStrictEqual({ capo: 0, fingered: "Bb" });
    expect(choices[3]).toStrictEqual({ capo: 3, fingered: "G" });
    expect(choices).toHaveLength(10);
    expect(capoChoices(null)[3]).toStrictEqual({ capo: 3, fingered: null });
  });

  it("names the key each instrument reads, once the song's key is known", () => {
    expect(instrumentChoices("F")).toStrictEqual([
      { instrument: undefined, label: "Concert pitch", written: null },
      { instrument: "Bb", label: "B♭ instrument", written: "G" },
      { instrument: "Eb", label: "E♭ instrument", written: "D" },
    ]);
    expect(instrumentChoices(null)).toHaveLength(0);
  });

  it("reads the saved instrument, and concert pitch for anything else", () => {
    expect(
      ["Eb", "", "F", 7].map((saved) => decodeInstrument(saved))
    ).toStrictEqual(["Eb", undefined, undefined, undefined]);
  });
});
