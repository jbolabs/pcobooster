import { describe, expect, it } from "vitest";

import { returnPlanItem } from "./plan-item-order";
import {
  movePlanRows,
  rowsBetween,
  rowsUnder,
  sectionDropTargets,
  shiftPlanRows,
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
    expect(
      idsOf(movePlanRows(plan, "Response", ["Song 3"], "Worship"))
    ).toStrictEqual([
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
    expect(
      idsOf(movePlanRows(plan, "Worship", ["Song 1", "Song 2"], "Sermon"))
    ).toStrictEqual([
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
    const moved = movePlanRows(plan, "Worship", ["Song 1", "Song 2"], "Song 3");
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

describe("moving neighboring rows together", () => {
  const rows = rowsBetween(plan, "Sermon", "Song 2");

  it("takes every row from one to the other, whichever was first", () => {
    expect(rows).toStrictEqual(["Song 2", "Message", "Sermon"]);
    expect(rowsBetween(plan, "Song 2", "Sermon")).toStrictEqual(rows);
    expect(rowsBetween(plan, "Song 2", "Gone")).toStrictEqual([]);
  });

  it("keeps their order when one in the middle is dragged", () => {
    expect(
      idsOf(movePlanRows(plan, "Message", ["Song 2", "Sermon"], "Countdown"))
    ).toStrictEqual([
      "Song 2",
      "Message",
      "Sermon",
      "Countdown",
      "Worship",
      "Song 1",
      "Response",
      "Song 3",
    ]);
  });

  it("steps past one row at a time, and stops at the end", () => {
    const down = shiftPlanRows(plan, rows, 1);
    expect(idsOf(down)).toStrictEqual([
      "Countdown",
      "Worship",
      "Song 1",
      "Response",
      "Song 2",
      "Message",
      "Sermon",
      "Song 3",
    ]);
    expect(idsOf(shiftPlanRows(down, rows, -1))).toStrictEqual(idsOf(plan));
    expect(idsOf(shiftPlanRows(plan, ["Response", "Song 3"], 1))).toStrictEqual(
      idsOf(plan)
    );
  });
});
