import { describe, expect, it } from "vitest";

import { buildDraft } from "./plan-item-draft";
import {
  invertPlanItemEdit,
  planItemEditField,
  reapplyPlanItemEdit,
} from "./plan-item-edit";
import type { PlanItemEdit } from "./plan-item-edit";
import type { PlanItem } from "./types";

const welcome: PlanItem = {
  id: "item-1",
  title: "Welcome",
  sequence: 1,
  itemType: "item",
  servicePosition: "during",
  length: 240,
  description: "",
  song: null,
  arrangement: null,
  key: null,
  htmlDetails: "",
  customArrangementSequence: [],
  layout: null,
};

const noteTyped: PlanItemEdit = {
  item: welcome,
  draft: { ...buildDraft(welcome), description: "Greet newcomers" },
  length: 240,
  optimisticArrangement: null,
  optimisticKey: null,
};

describe("reapplying an edit that failed to save", () => {
  it("keeps what was typed and the edits made to other fields since", () => {
    const retry = reapplyPlanItemEdit(noteTyped, {
      ...welcome,
      title: "Welcome and news",
      length: 300,
    });

    expect(retry.draft.description).toBe("Greet newcomers");
    expect(retry.draft.title).toBe("Welcome and news");
    expect(retry).toHaveLength(300);
  });

  it("keeps a new length over the one saved since", () => {
    const retry = reapplyPlanItemEdit(
      { ...noteTyped, draft: buildDraft(welcome), length: 90 },
      { ...welcome, length: 300, description: "Greet newcomers" }
    );

    expect(retry).toHaveLength(90);
    expect(retry.draft.description).toBe("Greet newcomers");
  });

  it("names an edit after its item and the fields it changes", () => {
    expect(planItemEditField(noteTyped)).toBe("item-1:description");
    expect(planItemEditField({ ...noteTyped, length: 90 })).toBe(
      "item-1:description:length"
    );
  });
});

describe("taking an edit back", () => {
  it("puts back the words that were there", () => {
    const back = invertPlanItemEdit(noteTyped);

    expect(back?.item.description).toBe("Greet newcomers");
    expect(back?.draft.description).toBe("");
  });

  it("refuses to undo a first arrangement, which can't be taken off again", () => {
    expect(
      invertPlanItemEdit({
        ...noteTyped,
        draft: { ...buildDraft(welcome), arrangementId: "9" },
      })
    ).toBeNull();
    expect(invertPlanItemEdit({ ...noteTyped, length: 90 })?.length).toBe(240);
  });
});
