import {
  clickTrack,
  countIn,
  readTempoText,
  tappedTempo,
} from "@pcobooster/planning-center-models/click-track";
import { describe, expect, it } from "vitest";

const counted = (bpm: number, meter: string) => {
  const track = clickTrack(bpm, meter);
  return track === null ? [] : countIn(track);
};

describe(clickTrack, () => {
  it("clicks each beat, louder on the first", () => {
    expect(clickTrack(120, "4/4")).toStrictEqual({
      secondsPerClick: 0.5,
      bar: ["bar", "beat", "beat", "beat"],
    });
    expect(clickTrack(60, "3/4")?.bar).toStrictEqual(["bar", "beat", "beat"]);
  });

  it("reads a slow 6/8 tempo as the big beats and a fast one as eighth notes", () => {
    const bar = ["bar", "between", "between", "beat", "between", "between"];
    expect(clickTrack(50, "6/8")).toStrictEqual({ secondsPerClick: 0.4, bar });
    expect(clickTrack(150, "6/8")).toStrictEqual({ secondsPerClick: 0.4, bar });
  });

  it("counts four when the meter is missing, and has no click without a tempo", () => {
    expect(clickTrack(60, null)?.bar).toHaveLength(4);
    expect(clickTrack(null, "4/4")).toBeNull();
    expect(clickTrack(0, "4/4")).toBeNull();
    expect(clickTrack(7000, "4/4")).toBeNull();
  });
});

describe(countIn, () => {
  it("counts one bar with every beat loud", () => {
    expect(counted(120, "4/4")).toStrictEqual(["bar", "bar", "bar", "bar"]);
    expect(counted(120, "3/4")).toStrictEqual(["bar", "bar", "bar"]);
  });

  it("counts a two-beat bar twice", () => {
    const bar = ["bar", "between", "between", "bar", "between", "between"];
    expect(counted(60, "6/8")).toStrictEqual([...bar, ...bar]);
  });
});

describe(readTempoText, () => {
  it.each([
    ["72", 72],
    [" 68.555 ", 68.56],
    ["68,5", 68.5],
    ["", null],
    ["fast", null],
    ["7200", null],
  ])("reads %j as %j", (text, bpm) => {
    expect(readTempoText(text)).toBe(bpm);
  });
});

describe(tappedTempo, () => {
  it("averages steady taps", () => {
    expect(tappedTempo([0, 510, 990, 1500])).toBe(120);
  });

  it("waits for four taps, and starts over after a pause", () => {
    expect(tappedTempo([0, 500, 1000])).toBeNull();
    expect(tappedTempo([0, 500, 1000, 1500, 9000])).toBeNull();
    expect(tappedTempo([0, 500, 9000, 10_000, 11_000, 12_000])).toBe(60);
  });
});
