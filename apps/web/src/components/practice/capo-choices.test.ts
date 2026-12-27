import { parseKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import { describe, expect, it } from "vitest";

import { capoChoices } from "@/components/practice/capo-choices";

describe("capo choices", () => {
  it("names the shapes each fret plays the song in", () => {
    expect(capoChoices(parseKey("A")).slice(0, 3)).toStrictEqual([
      { fret: 0, name: "No capo", playedIn: null },
      { fret: 1, name: "Fret 1", playedIn: "Ab shapes" },
      { fret: 2, name: "Fret 2", playedIn: "G shapes" },
    ]);
  });

  it("leaves the shapes out when the key isn’t known", () => {
    expect(capoChoices(null)[2]).toStrictEqual({
      fret: 2,
      name: "Fret 2",
      playedIn: null,
    });
  });
});
