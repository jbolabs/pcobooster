import { describe, expect, it } from "vitest";

import { NO_LOOP } from "./loop";
import { keepInLoop, loopAfterEnd } from "./track-audio";
import type { TrackAudio } from "./track-audio";

const audioAt = (currentTime: number) => {
  const audio: TrackAudio & { playing: boolean } = {
    currentTime,
    playbackRate: 1,
    playing: false,
    play: () => {
      audio.playing = true;
    },
  };
  return audio;
};

const loop = { kind: "looping", start: 12, end: 30 } as const;

describe("a recording in a loop", () => {
  it("goes back to the start at the end of the passage and plays on until then", () => {
    const audio = audioAt(29.9);
    keepInLoop(audio, loop, 29.9);
    expect(audio.currentTime).toBe(29.9);
    keepInLoop(audio, loop, 30.05);
    expect(audio.currentTime).toBe(12);
  });

  it("starts over when the recording itself ends, but only while looping", () => {
    const looping = audioAt(30);
    loopAfterEnd(looping, loop);
    expect([looping.currentTime, looping.playing]).toStrictEqual([12, true]);
    const plain = audioAt(30);
    loopAfterEnd(plain, NO_LOOP);
    expect([plain.currentTime, plain.playing]).toStrictEqual([30, false]);
  });
});
