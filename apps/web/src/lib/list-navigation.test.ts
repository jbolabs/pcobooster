import { describe, expect, it } from "vitest";

import { steppedRowIndex } from "./list-navigation";

describe(steppedRowIndex, () => {
  it("moves one row at a time", () => {
    expect(
      steppedRowIndex({ count: 5, focused: 2, firstOnScreen: 0, offset: 1 })
    ).toBe(3);
    expect(
      steppedRowIndex({ count: 5, focused: 2, firstOnScreen: 0, offset: -1 })
    ).toBe(1);
  });

  it("starts at the first row on screen when no row is focused", () => {
    expect(
      steppedRowIndex({ count: 9, focused: null, firstOnScreen: 4, offset: 1 })
    ).toBe(4);
  });

  it("stops at both ends", () => {
    expect(
      steppedRowIndex({ count: 5, focused: 4, firstOnScreen: 0, offset: 1 })
    ).toBeNull();
    expect(
      steppedRowIndex({ count: 5, focused: 0, firstOnScreen: 0, offset: -1 })
    ).toBeNull();
  });
});
