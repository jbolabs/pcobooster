import { describe, expect, it } from "vitest";

import { arrangementClick, clickSamples } from "./click";

const click = (bpm: number, meter: string | null) => {
  const made = arrangementClick({ bpm, meter });
  if (made === null) {
    throw new Error("Expected a click");
  }
  return made;
};

/** The times, to the hundredth of a second, where sound follows silence. */
const strikes = (samples: Float32Array, sampleRate: number): number[] => {
  const times: number[] = [];
  let quiet = sampleRate;
  for (const [index, sample] of samples.entries()) {
    if (Math.abs(sample) > 0.05) {
      if (quiet > sampleRate / 20) {
        times.push(Math.round((index / sampleRate) * 100) / 100);
      }
      quiet = 0;
    } else {
      quiet += 1;
    }
  }
  return times;
};

describe(arrangementClick, () => {
  it("counts four beats when Planning Center has no meter", () => {
    expect(click(120, null)).toStrictEqual({
      bpm: 120,
      secondsPerBeat: 0.5,
      bar: ["strong", "weak", "weak", "weak"],
      countInBars: 1,
    });
  });

  it("counts a slow 6/8 in two, twice over before the song", () => {
    expect(click(60, "6/8")).toMatchObject({
      secondsPerBeat: 1,
      bar: ["strong", "weak"],
      countInBars: 2,
    });
  });

  it("counts every eighth of a fast 6/8, leaning on the first and fourth", () => {
    expect(click(180, "6/8").bar).toStrictEqual([
      "strong",
      "weak",
      "weak",
      "strong",
      "weak",
      "weak",
    ]);
  });

  it("has no click without a usable tempo", () => {
    const tempos = [null, 0, -10, Number.NaN, 5000, 72];
    expect(
      tempos.map((bpm) => arrangementClick({ bpm, meter: "4/4" }) === null)
    ).toStrictEqual([true, true, true, true, true, false]);
  });
});

describe(clickSamples, () => {
  it("strikes on each beat and lasts exactly one bar", () => {
    const samples = clickSamples(click(120, "3/4"), "bar", 8000);
    expect(samples).toHaveLength(12_000);
    expect(strikes(samples, 8000)).toStrictEqual([0, 0.5, 1]);
  });

  it("counts a two-beat bar in twice", () => {
    const samples = clickSamples(click(60, "2/4"), "countIn", 8000);
    expect(strikes(samples, 8000)).toStrictEqual([0, 1, 2, 3]);
  });
});
