import { updatePlanTitles } from "@pcobooster/api/modules/planning-center/plan-titles";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

/** Planning Center holding one titled plan in a series; an emptied title reads back as null. */
const savedPlan = () => {
  const attributes: PCResource["attributes"] = {
    title: "Hope arrives",
    series_title: "Advent",
  };
  return {
    updatePlan: (
      _serviceTypeId: string,
      id: string,
      changes: PCResource["attributes"]
    ) =>
      Effect.sync((): PCResource => {
        for (const [name, value] of Object.entries(changes)) {
          attributes[name] = value === "" ? null : value;
        }
        return { id, type: "Plan", attributes };
      }),
  };
};

describe(updatePlanTitles, () => {
  it.each([
    [{ title: "Peace" }, { title: "Peace", seriesTitle: "Advent" }],
    [{ seriesTitle: "" }, { title: "Hope arrives", seriesTitle: "" }],
  ])("saves %j and leaves the rest", async (edit, saved) => {
    await expect(
      Effect.runPromise(
        updatePlanTitles(
          { serviceTypeId: "st-1", planId: "plan-1", ...edit },
          savedPlan()
        )
      )
    ).resolves.toStrictEqual(saved);
  });
});
