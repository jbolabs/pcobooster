import { describe, expect, it } from "vitest";

import { matchesSearchText } from "./search-text";

describe(matchesSearchText, () => {
  it.each([
    ["jose", "José Álvarez"],
    ["JOSÉ", "Jose Alvarez"],
    ["obrien", "Kate O’Brien"],
    ["alvarez jose", "José Álvarez"],
    ["  rowan   west ", "Rowan West"],
    ["stone", "Mary Featherstonehaugh"],
    ["김", "김민준"],
    ["", "Rowan West"],
  ])("finds %j in %j", (search, name) => {
    expect(matchesSearchText(search, name)).toBeTruthy();
  });

  it("needs every word typed", () => {
    expect(matchesSearchText("rowan shaw", "Rowan West")).toBeFalsy();
  });

  it("doesn't find a day in the middle of a number", () => {
    expect(matchesSearchText("jan 3", "Sun, Jan 13, 2027")).toBeFalsy();
    expect(matchesSearchText("jan 3", "Sun, Jan 3, 2027")).toBeTruthy();
  });

  it("reads several texts as one", () => {
    expect(
      matchesSearchText("vocals casey", "Casey Monroe", "Vocals")
    ).toBeTruthy();
  });
});
