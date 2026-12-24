import { describe, expect, it } from "vitest";

import {
  stageColumns,
  stagePages,
  turnForKey,
  turnForPointer,
  turnPage,
} from "@/lib/stage-view";

describe("stage pages", () => {
  it("fits more columns on a wide screen and fewer as the text grows", () => {
    expect(stageColumns(361, "base")).toBe(1);
    expect(stageColumns(1290, "base")).toBe(3);
    expect(stageColumns(1290, "2xl")).toBe(2);
  });

  it("counts a page for each screenful of columns", () => {
    // Three columns of 368 with gaps of 48 are one 1200-wide screen; a fourth starts page two.
    expect(stagePages(1200, 1200)).toBe(1);
    expect(stagePages(1616, 1200)).toBe(2);
    expect(stagePages(2448, 1200)).toBe(2);
    expect(stagePages(2864, 1200)).toBe(3);
  });
});

describe("turning", () => {
  it("moves within a song and leaves it at either end", () => {
    expect(turnPage(0, 2, "next")).toBe(1);
    expect(turnPage(1, 2, "next")).toBe("leave");
    expect(turnPage(1, 2, "previous")).toBe(0);
    expect(turnPage(0, 2, "previous")).toBe("leave");
  });

  it("reads the keys foot pedals send", () => {
    expect(["PageDown", "ArrowRight", " "].map(turnForKey)).toStrictEqual([
      "next",
      "next",
      "next",
    ]);
    expect(turnForKey("PageUp")).toBe("previous");
    expect(turnForKey("a")).toBeNull();
  });

  it.each([
    ["a swipe left", 300, 200, 100, "next"],
    ["a swipe right", 100, 200, 100, "previous"],
    ["a tap on the left", 60, 62, 100, "previous"],
    ["a tap elsewhere", 300, 300, 100, "next"],
    ["a small drag", 300, 275, 100, null],
    ["a drag down", 300, 250, 300, null],
  ])("reads %s", (_name, startX, endX, endY, turn) => {
    expect(
      turnForPointer({ startX, endX, startY: 100, endY, width: 390 })
    ).toBe(turn);
  });
});
