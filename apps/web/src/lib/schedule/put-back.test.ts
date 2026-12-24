import { describe, expect, it } from "vitest";

import { putBack } from "./put-back";

const times = (...ids: string[]) => ids.map((id) => ({ id }));

describe("putting a removed time back", () => {
  it("returns it to its place", () => {
    expect(
      putBack(
        times("rehearsal", "first", "second"),
        times("rehearsal", "second"),
        "first"
      )
    ).toStrictEqual([{ id: "rehearsal" }, { id: "first" }, { id: "second" }]);
  });

  it("leaves out another time removed since, and keeps one added since", () => {
    expect(
      putBack(
        times("rehearsal", "first", "second"),
        times("rehearsal", "evening"),
        "second"
      )
    ).toStrictEqual([{ id: "rehearsal" }, { id: "evening" }, { id: "second" }]);
  });

  it("does not add it twice after a refetch brought it back", () => {
    expect(
      putBack(times("rehearsal", "first"), times("rehearsal", "first"), "first")
    ).toStrictEqual([{ id: "rehearsal" }, { id: "first" }]);
  });
});
