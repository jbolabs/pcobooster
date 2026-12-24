import { describe, expect, it } from "vitest";

import {
  canPressLoop,
  loopLabel,
  loopPassage,
  loopSeek,
  NO_LOOP,
  pressLoop,
} from "./loop";

describe("looping a passage with one button", () => {
  it("marks the start, then the end, then stops", () => {
    const marking = pressLoop(NO_LOOP, 65);
    expect(loopLabel(marking)).toBe("End Loop");
    const looping = pressLoop(marking, 80.4);
    expect(loopPassage(looping)).toBe("1:05 to 1:20");
    expect(pressLoop(looping, 70)).toStrictEqual({ kind: "off" });
  });

  it("loops back from an end marked before the start, and ignores a double tap", () => {
    const marking = pressLoop(NO_LOOP, 30);
    expect(pressLoop(marking, 12)).toStrictEqual({
      kind: "looping",
      start: 12,
      end: 30,
    });
    expect(loopLabel(pressLoop(marking, 30.2))).toBe("End Loop");
  });

  it("takes the second press only once there is a passage to repeat", () => {
    const marking = pressLoop(NO_LOOP, 30);
    expect(
      [30, 30.9, 31, 12].map((time) => canPressLoop(marking, time))
    ).toStrictEqual([false, false, true, true]);
    expect(canPressLoop(NO_LOOP, 0)).toBeTruthy();
  });

  it("returns to the start at the end and after a seek outside, but not for a near miss", () => {
    const looping = { kind: "looping", start: 12, end: 30 } as const;
    expect(loopSeek(looping, 30)).toBe(12);
    expect(loopSeek(looping, 5)).toBe(12);
    expect(loopSeek(looping, 11.9)).toBeNull();
    expect(loopSeek(looping, 20)).toBeNull();
    expect(loopSeek({ kind: "marking", start: 12 }, 40)).toBeNull();
  });
});
