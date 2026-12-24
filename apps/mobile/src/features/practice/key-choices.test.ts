import { describe, expect, it } from "vitest";

import { capoChoices, otherKeys } from "./key-choices";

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
});
