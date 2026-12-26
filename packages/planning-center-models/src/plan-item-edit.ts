import { buildDraft } from "@pcobooster/planning-center-models/plan-item-draft";
import type { DraftState } from "@pcobooster/planning-center-models/plan-item-draft";
import {
  applyPlanItemDraft,
  planItemArrangementOf,
} from "@pcobooster/planning-center-models/plan-item-order";
import type {
  ArrangementOption,
  KeyOption,
  PlanItem,
  PlanItemArrangement,
  PlanItemKey,
} from "@pcobooster/planning-center-models/types";

/** A change to a plan item: the item it was made on, and every field as it should be saved. */
export interface PlanItemEdit {
  item: PlanItem;
  draft: DraftState;
  length: number | null;
  optimisticArrangement: PlanItemArrangement | null;
  optimisticKey: PlanItemKey | null;
}

/** Another of the song's keys, with the arrangement it belongs to. */
export const keyEditOf = (
  item: PlanItem,
  arrangement: ArrangementOption,
  key: KeyOption
): PlanItemEdit => ({
  item,
  draft: {
    ...buildDraft(item),
    arrangementId: arrangement.id,
    keyId: key.id,
  },
  length: item.length,
  optimisticArrangement: planItemArrangementOf(arrangement),
  optimisticKey: key,
});

const changesOf = ({ item, draft, length }: PlanItemEdit) => {
  const before = buildDraft(item);
  return {
    title: draft.title !== before.title,
    servicePosition: draft.servicePosition !== before.servicePosition,
    description: draft.description !== before.description,
    // A key belongs to its arrangement, so the two move together.
    arrangement:
      draft.arrangementId !== before.arrangementId ||
      draft.keyId !== before.keyId,
    length: length !== item.length,
  };
};

/** Names what an edit changes on its item; two edits of the same field share it. */
export const planItemEditField = (edit: PlanItemEdit): string =>
  [
    edit.item.id,
    ...Object.entries(changesOf(edit)).flatMap(([field, changed]) =>
      changed ? [field] : []
    ),
  ].join(":");

/** The same change made on the item as it is now, so later edits to its other fields stay. */
export const reapplyPlanItemEdit = (
  edit: PlanItemEdit,
  current: PlanItem
): PlanItemEdit => {
  const changes = changesOf(edit);
  const latest = buildDraft(current);
  const song = changes.arrangement
    ? {
        ids: edit.draft,
        arrangement: edit.optimisticArrangement,
        key: edit.optimisticKey,
      }
    : { ids: latest, arrangement: current.arrangement, key: current.key };
  return {
    item: current,
    draft: {
      ...latest,
      title: changes.title ? edit.draft.title : latest.title,
      servicePosition: changes.servicePosition
        ? edit.draft.servicePosition
        : latest.servicePosition,
      description: changes.description
        ? edit.draft.description
        : latest.description,
      arrangementId: song.ids.arrangementId,
      keyId: song.ids.keyId,
    },
    length: changes.length ? edit.length : current.length,
    optimisticArrangement: song.arrangement,
    optimisticKey: song.key,
  };
};

/** Planning Center can swap an item's arrangement or key but not take them off again. */
const picksFirstArrangementOrKey = ({ item, draft }: PlanItemEdit): boolean =>
  (item.arrangement === null && draft.arrangementId !== "") ||
  (item.key === null && draft.keyId !== "");

/** The edit that puts an item back as it was before `edit`, or null when nothing can. */
export const invertPlanItemEdit = (edit: PlanItemEdit): PlanItemEdit | null => {
  if (picksFirstArrangementOrKey(edit)) {
    return null;
  }
  const { item, draft, length, optimisticArrangement, optimisticKey } = edit;
  return {
    item: applyPlanItemDraft(
      item,
      draft,
      length,
      optimisticArrangement,
      optimisticKey
    ),
    draft: buildDraft(item),
    length: item.length,
    optimisticArrangement: item.arrangement,
    optimisticKey: item.key,
  };
};
