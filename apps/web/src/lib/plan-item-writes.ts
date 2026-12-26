import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { productClient } from "@/product-client";

interface PlanAddress {
  readonly serviceTypeId: string;
  readonly planId: string;
}

/** Whether the item was removed. */
export const deletePlanItem = async (
  { serviceTypeId, planId }: PlanAddress,
  itemId: string
) => {
  try {
    await productClient.run((api) =>
      api.planItems.delete({ params: { itemId, serviceTypeId, planId } })
    );
    return true;
  } catch {
    return false;
  }
};

/** Puts an item's team notes on its copy, or throws when one can't be. */
export const copyTeamNotes = async (
  { serviceTypeId, planId }: PlanAddress,
  itemId: string,
  { notes = [] }: PlanItem
) => {
  const written = notes.filter(({ content }) => content.trim() !== "");
  if (written.length === 0) {
    return;
  }
  const categories = await productClient.run((api) =>
    api.planItems.noteCategories({ params: { serviceTypeId } })
  );
  for (const { category, content } of written) {
    const found = categories.find(({ name }) => name === category);
    if (found === undefined) {
      throw new Error(`No note category is named ${category}.`);
    }
    // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- one write at a time stays inside Planning Center's rate limit
    await productClient.run((api) =>
      api.planItems.setNote({
        params: { serviceTypeId, planId, itemId, categoryId: found.id },
        payload: { content },
      })
    );
  }
};
