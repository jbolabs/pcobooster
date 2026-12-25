import { clampPlanItemLength } from "@pcobooster/planning-center-models/plan-item-draft";
import type { PlanItemEdit } from "@pcobooster/planning-center-models/plan-item-edit";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { productClient } from "@/product-client";

const servicePositionOf = (
  value: string
): "pre" | "during" | "post" | undefined =>
  value === "pre" || value === "during" || value === "post" ? value : undefined;

const savedLengthOf = (length: number | null) =>
  length === null ? null : clampPlanItemLength(length) || null;

/** Sends every field of an edited plan item to Planning Center. */
export const savePlanItemEdit = async (
  plan: { readonly serviceTypeId: string; readonly planId: string },
  { item, draft, length }: Pick<PlanItemEdit, "item" | "draft" | "length">
): Promise<PlanItem> =>
  await productClient.run((api) =>
    api.planItems.update({
      params: { itemId: item.id, ...plan },
      payload: {
        title: item.song ? item.title : draft.title,
        servicePosition: servicePositionOf(draft.servicePosition),
        length: item.itemType === "header" ? undefined : savedLengthOf(length),
        description: draft.description,
        songId: undefined,
        arrangementId: draft.arrangementId || undefined,
        keyId: draft.keyId || undefined,
      },
    })
  );
