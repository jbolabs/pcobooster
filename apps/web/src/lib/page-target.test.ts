import { describe, expect, it } from "vitest";

import { highlightedPage } from "./page-target";
import type { PageTarget } from "./page-target";

const song: PageTarget = { page: "song", songId: "5501" };
const person: PageTarget = { page: "person", personId: "4100154" };

describe(highlightedPage, () => {
  it("loads a search's best match", () => {
    expect(
      highlightedPage([{ id: "a", target: song }], "a", true)
    ).toStrictEqual({ page: "song", songId: "5501" });
  });

  it("waits for a choice when nothing is typed", () => {
    const entries = [
      { id: "a", target: song },
      { id: "b", target: song },
    ];
    expect(highlightedPage(entries, "a", false)).toBeNull();
    expect(highlightedPage(entries, "b", false)).toStrictEqual({
      page: "song",
      songId: "5501",
    });
  });

  it("loads a person only once someone moves to them", () => {
    const entries = [
      { id: "a", target: person },
      { id: "b", target: person },
    ];
    expect(highlightedPage(entries, "a", true)).toBeNull();
    expect(highlightedPage(entries, "b", true)).toStrictEqual({
      page: "person",
      personId: "4100154",
    });
  });
});
