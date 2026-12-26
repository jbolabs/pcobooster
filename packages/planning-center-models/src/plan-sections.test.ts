import { describe, expect, it } from "vitest";

import { returnPlanItem } from "./plan-item-order";
import {
  movePlanSection,
  rowsUnder,
  sectionDropTargets,
} from "./plan-sections";
import type { PlanItem } from "./types";

const HEADERS = new Set(["Worship", "Message", "Response"]);

const planItem = (id: string): PlanItem => ({
  id,
  title: id,
  sequence: 1,
  itemType: HEADERS.has(id) ? "header" : "item",
  servicePosition: "during",
  length: null,
  description: "",
  song: null,
  arrangement: null,
  key: null,
  htmlDetails: "",
  customArrangementSequence: [],
  layout: null,
});

const plan = [
  "Countdown",
  "Worship",
  "Song 1",
  "Song 2",
  "Message",
  "Sermon",
  "Response",
  "Song 3",
].map(planItem);

const idsOf = (items: readonly PlanItem[]) => items.map(({ id }) => id);

describe("moving a section by its header", () => {
  it("takes the rows up to the next header", () => {
    expect(rowsUnder(plan, "Worship")).toStrictEqual(["Song 1", "Song 2"]);
    expect(rowsUnder(plan, "Response")).toStrictEqual(["Song 3"]);
  });

  it("moves other rows alone", () => {
    expect([
      rowsUnder(plan, "Song 1"),
      rowsUnder(plan, "Countdown"),
    ]).toStrictEqual([[], []]);
    expect(rowsUnder(plan, "Message")).toStrictEqual(["Sermon"]);
  });

  it("offers only places between sections, below what comes first", () => {
    expect([...sectionDropTargets(plan, "Message")]).toStrictEqual([
      "Worship",
      "Message",
      "Song 3",
    ]);
  });

  it("lands before a header above it", () => {
    expect(idsOf(movePlanSection(plan, "Response", "Worship"))).toStrictEqual([
      "Countdown",
      "Response",
      "Song 3",
      "Worship",
      "Song 1",
      "Song 2",
      "Message",
      "Sermon",
    ]);
  });

  it("lands after the last row of a section below it", () => {
    expect(idsOf(movePlanSection(plan, "Worship", "Sermon"))).toStrictEqual([
      "Countdown",
      "Message",
      "Sermon",
      "Worship",
      "Song 1",
      "Song 2",
      "Response",
      "Song 3",
    ]);
  });

  it("goes back whole", () => {
    const moved = movePlanSection(plan, "Worship", "Song 3");
    expect(
      idsOf(returnPlanItem(moved, "Worship", idsOf(plan), ["Song 1", "Song 2"]))
    ).toStrictEqual([
      "Countdown",
      "Worship",
      "Song 1",
      "Song 2",
      "Message",
      "Sermon",
      "Response",
      "Song 3",
    ]);
  });
});
