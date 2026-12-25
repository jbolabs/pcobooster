import { describe, expect, it } from "vitest";

import { planPanes } from "./panes";

describe("plan panes", () => {
  it("shows one tab at a time without room for two", () => {
    expect(planPanes("Plan", false)).toStrictEqual({
      order: true,
      tab: null,
      choices: ["Plan", "Lineup", "Files", "Times"],
    });
    expect(planPanes("Times", false)).toStrictEqual({
      order: false,
      tab: "Times",
      choices: ["Plan", "Lineup", "Files", "Times"],
    });
  });

  it("keeps the order beside the open tab, starting on Teams", () => {
    expect(planPanes("Plan", true)).toStrictEqual({
      order: true,
      tab: "Lineup",
      choices: ["Lineup", "Files", "Times"],
    });
    expect(planPanes("Files", true)).toStrictEqual({
      order: true,
      tab: "Files",
      choices: ["Lineup", "Files", "Times"],
    });
  });
});
