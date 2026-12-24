import {
  getSingleRelationshipId,
  normalizeItemNote,
} from "@pcobooster/api/modules/planning-center/plan-items-shared";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterPlanItemsService } from "@pcobooster/api/planning-center/services/plan-items-service";
import type {
  NoteCategory,
  PlanItemsSetNoteInput,
} from "@pcobooster/contracts/http/plan-items";
import {
  isNonEmptyString,
  isNumber,
  isString,
} from "@pcobooster/planning-center-models/json";
import type {
  PCResource,
  PlanItemNote,
} from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

const sequenceOf = ({ attributes }: PCResource): number =>
  isNumber(attributes.sequence)
    ? attributes.sequence
    : Number.POSITIVE_INFINITY;

export const getNoteCategories = (
  serviceTypeId: string,
  planItemsService: Pick<PlanningCenterPlanItemsService, "getNoteCategories">
): Effect.Effect<NoteCategory[], PlanningCenterError> =>
  Effect.map(planItemsService.getNoteCategories(serviceTypeId), (categories) =>
    categories
      .filter(({ attributes }) => !isNonEmptyString(attributes.deleted_at))
      .toSorted((a, b) => sequenceOf(a) - sequenceOf(b))
      .map(({ id, attributes }) => ({
        id,
        name: isString(attributes.name) ? attributes.name.trim() : "",
      }))
  );

/**
 * Sets a team's note on an item. Planning Center keeps one note per category, so the item's
 * current notes are read first: a browser's copy may be behind, and adding a second note where
 * someone else just wrote one would leave two.
 */
export const setPlanItemNote = (
  input: PlanItemsSetNoteInput,
  planItemsService: Pick<
    PlanningCenterPlanItemsService,
    "getPlanItem" | "createItemNote" | "updateItemNote" | "deleteItemNote"
  >
): Effect.Effect<PlanItemNote | null, PlanningCenterError> =>
  Effect.gen(function* setNote() {
    const { included } = yield* planItemsService.getPlanItem(
      input.serviceTypeId,
      input.planId,
      input.itemId
    );
    const current = included.find(
      ({ type, relationships }) =>
        type === "ItemNote" &&
        getSingleRelationshipId(relationships?.item_note_category) ===
          input.categoryId
    );
    if (input.content === "") {
      if (current !== undefined) {
        yield* planItemsService.deleteItemNote(input, current.id);
      }
      return null;
    }
    const saved =
      current === undefined
        ? yield* planItemsService.createItemNote(
            input,
            input.categoryId,
            input.content
          )
        : yield* planItemsService.updateItemNote(
            input,
            current.id,
            input.content
          );
    return normalizeItemNote(saved);
  });
