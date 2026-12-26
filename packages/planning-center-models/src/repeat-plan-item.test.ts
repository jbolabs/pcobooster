import {
  repeatPlanItem,
  repeatPlanRows,
} from "@pcobooster/planning-center-models/repeat-plan-item";
import type {
  PlanItem,
  PlanItemType,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const itemTypeOf = (title: string): PlanItemType => {
  if (title.startsWith("# ")) {
    return "header";
  }
  return title.startsWith("~ ") ? "song" : "item";
};

/** "# Title" is a header and "~ Title" a song. */
const plan = (prefix: string, ...titles: string[]): PlanItem[] =>
  titles.map((title, index) => ({
    id: `${prefix}${index + 1}`,
    title: title.replace(/^[#~] /u, ""),
    itemType: itemTypeOf(title),
    sequence: index + 1,
    servicePosition: "during",
    length: null,
    description: "",
    htmlDetails: "",
    customArrangementSequence: [],
    song: title.startsWith("~ ")
      ? { id: title, title, author: "", themes: "", lastScheduledAt: null }
      : null,
    arrangement: null,
    key: null,
    layout: null,
  }));

/** Which row it would follow, by title. */
const placeOf = (itemId: string, from: PlanItem[], to: PlanItem[]) => {
  const repeated = repeatPlanItem(itemId, from, to);
  return repeated.kind === "same" ? "same" : (repeated.after?.title ?? "first");
};

describe(repeatPlanItem, () => {
  const here = plan("h", "~ Grace", "Welcome", "Baptism class", "Sermon");

  it("follows the row it follows here, whatever songs are around it", () => {
    const there = plan("t", "~ Mercy", "~ Hope", "welcome ", "~ Joy", "Sermon");
    expect(placeOf("h3", here, there)).toBe("welcome ");
  });

  it("comes before the next row when the other plan lacks the one before", () => {
    expect(
      placeOf("h3", here, plan("t", "~ Mercy", "Sermon", "Blessing"))
    ).toBe("Mercy");
    expect(placeOf("h3", here, plan("t", "Sermon", "Blessing"))).toBe("first");
  });

  it("goes last on a plan with none of the same rows", () => {
    expect(placeOf("h3", here, plan("t", "~ Mercy", "Lunch"))).toBe("Lunch");
    expect(placeOf("h3", here, [])).toBe("first");
  });

  it("knows a plan that has it, but not by a header of that name", () => {
    expect(placeOf("h3", here, plan("t", "Welcome", "Baptism Class!"))).toBe(
      "same"
    );
    expect(placeOf("h3", here, plan("t", "Welcome", "# Baptism class"))).toBe(
      "Welcome"
    );
  });

  it("keeps to the second service when both have a row of that name", () => {
    const two = plan(
      "h",
      "Welcome",
      "Sermon",
      "# Evening",
      "Welcome",
      "Baptism"
    );
    const there = plan(
      "t",
      "Welcome",
      "~ Hope",
      "# Evening",
      "Welcome",
      "Lunch"
    );
    const repeated = repeatPlanItem("h5", two, there);
    expect(repeated.kind === "add" ? repeated.after?.id : null).toBe("t4");
  });

  it("puts a whole section between two others, whatever its own rows match", () => {
    const from = plan("h", "# Worship", "Welcome", "# Communion", "Prayer");
    const there = plan(
      "t",
      "Prayer",
      "# Worship",
      "Welcome",
      "~ Hope",
      "# Message"
    );
    const repeated = repeatPlanItem("h3", from, there);
    expect(repeated.kind === "add" ? repeated.after?.id : null).toBe("t4");
    expect(
      repeated.kind === "add" ? repeated.rows.map(({ id }) => id) : []
    ).toStrictEqual(["h3", "h4"]);
  });
});

describe(repeatPlanRows, () => {
  const from = plan(
    "h",
    "# Worship",
    "~ Grace",
    "~ Mercy",
    "Welcome",
    "Sermon"
  );
  const repeat = (...titles: string[]) => {
    const repeated = repeatPlanRows(
      ["h2", "h3", "h4"],
      from,
      plan("t", ...titles)
    );
    return repeated.kind === "same"
      ? "same"
      : [repeated.rows.map(({ title }) => title), repeated.after?.title];
  };

  it("adds them together where they were", () => {
    expect(repeat("# Worship", "~ Joy", "Sermon")).toStrictEqual([
      ["Grace", "Mercy", "Welcome"],
      "Worship",
    ]);
  });

  it("leaves out what the other plan has", () => {
    expect(repeat("# Worship", "Welcome", "~ Mercy", "Sermon")).toStrictEqual([
      ["Grace"],
      "Worship",
    ]);
    expect(repeat("Welcome", "~ Mercy", "~ Grace")).toBe("same");
  });
});
