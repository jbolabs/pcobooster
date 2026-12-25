import { describe, expect, it } from "vitest";

import { fitsTwoPanes } from "./two-pane-layout";

describe(fitsTwoPanes, () => {
  it.each([
    ["iPad 11-inch on its side", 1210, 834, true],
    ["iPad mini on its side", 1133, 744, true],
    ["iPad 13-inch upright", 1032, 1376, true],
    ["iPad 11-inch upright", 834, 1210, false],
    ["iPad sharing the screen with another app", 600, 834, false],
    ["iPhone Pro Max on its side", 956, 440, false],
  ])("%s", (_name, width, height, expected) => {
    expect(fitsTwoPanes({ width, height })).toBe(expected);
  });
});
