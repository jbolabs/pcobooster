import { describe, expect, it } from "vitest";

import { hotkeyChordSegments } from "./hotkey-display";

describe(hotkeyChordSegments, () => {
  it("gives each step of a sequence its own key", () => {
    expect(hotkeyChordSegments(["G", "S"])).toStrictEqual(["G", "S"]);
  });

  it("splits a chord into its keys", () => {
    expect(hotkeyChordSegments("Alt+J")).toHaveLength(2);
  });
});
