import { clickTrack } from "@pcobooster/planning-center-models/click-track";
import { describe, expect, it } from "vitest";

import { clickFile } from "./click-file";

const HEADER_BYTES = 44;

describe(clickFile, () => {
  it("is a WAV file of a count-in and ten minutes of bars", () => {
    const track = clickTrack(120, "4/4");
    if (track === null) {
      throw new Error("120 bpm has a click");
    }
    const file = clickFile(track);
    const text = (start: number, end: number) =>
      String.fromCodePoint(...file.subarray(start, end));
    expect(text(0, 4) + text(8, 12)).toBe("RIFFWAVE");
    // Two seconds of count-in and 600 of bars, 8000 one-byte samples a second.
    expect(file).toHaveLength(HEADER_BYTES + 602 * 8000);
    expect(new DataView(file.buffer).getUint32(40, true)).toBe(602 * 8000);
    // Silent just before the last beat, and sounding just after it.
    const lastBeat = file.length - 4000;
    expect(file[lastBeat - 1]).toBe(128);
    expect(Math.max(...file.subarray(lastBeat, lastBeat + 40))).toBeGreaterThan(
      150
    );
  });
});
