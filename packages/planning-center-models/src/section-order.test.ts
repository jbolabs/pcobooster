import {
  isSameSectionOrder,
  ownSectionOrder,
  sectionChoices,
} from "@pcobooster/planning-center-models/section-order";
import { describe, expect, it } from "vitest";

describe(sectionChoices, () => {
  it("offers the song's own sections once, then common ones it lacks", () => {
    expect(
      sectionChoices(
        ["Verse 1", "Chorus 1", "Verse 2", "Chorus 1"],
        "VERSE 1\nLight\n\nCHORUS\nRise\n\nBRIDGE (x2)\nAlways"
      )
    ).toStrictEqual([
      "Verse 1",
      "Chorus 1",
      "Verse 2",
      "Bridge",
      "Intro",
      "PreChorus",
      "Instrumental",
      "Tag",
      "Outro",
      "Ending",
    ]);
  });

  it("offers the common sections to a song without an order or chart", () => {
    expect(sectionChoices([], "")).toStrictEqual([
      "Intro",
      "Verse 1",
      "PreChorus",
      "Chorus",
      "Bridge",
      "Instrumental",
      "Tag",
      "Outro",
      "Ending",
    ]);
  });
});

describe(isSameSectionOrder, () => {
  it("reads a section without a number as its first", () => {
    expect(isSameSectionOrder(["Chorus"], ["Chorus 1"])).toBeTruthy();
    expect(isSameSectionOrder(["Chorus"], ["Chorus 2"])).toBeFalsy();
    expect(isSameSectionOrder(["Chorus"], ["Chorus", "Tag"])).toBeFalsy();
  });
});

describe(ownSectionOrder, () => {
  it("keeps an order only while it differs from the song's usual one", () => {
    const usual = ["Verse 1", "Chorus 1", "Bridge"];
    expect([
      ownSectionOrder(["Verse", "Chorus"], usual),
      ownSectionOrder(["Verse", "Chorus", "Bridge"], usual),
    ]).toStrictEqual([["Verse", "Chorus"], []]);
  });
});
