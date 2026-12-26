/** The run sheet's items. */
import { read, write } from "@pcobooster/contracts/http/endpoint";
import { planningCenterGroup } from "@pcobooster/contracts/http/group";
import {
  planItemLeaderSchema,
  planItemNoteSchema,
  planItemSchema,
  planItemServicePositionSchema,
} from "@pcobooster/contracts/http/plan-item-schemas";
import {
  mutableArray,
  nonNegativeInteger,
  requiredId,
} from "@pcobooster/contracts/http/schema";
import { Struct, Schema } from "effect";

/** Optional text, trimmed. */
const optionalText = Schema.optional(Schema.Trim);
/** `requiredId.nullish()`. */
const optionalNullableId = Schema.optional(Schema.NullOr(requiredId));

export const planItemsListInputSchema = Schema.Struct({
  serviceTypeId: requiredId,
  planId: requiredId,
});

/** Plans per `planItems.pastSongs` call: one request each. */
export const PAST_SONGS_BATCH_SIZE = 24;

export const pastSongsInputSchema = Schema.Struct({
  plans: mutableArray(planItemsListInputSchema).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(PAST_SONGS_BATCH_SIZE)
  ),
});

export const pastSongsSchema = Schema.Struct({
  plans: mutableArray(
    Schema.Struct({
      planId: Schema.String,
      /** Without the ones in reserve. Null when the plan's whole order can't be read. */
      songs: Schema.NullOr(
        mutableArray(
          Schema.Struct({
            songId: Schema.String,
            /** Which service it was in; null when the order is one, or doesn't say. */
            half: Schema.NullOr(Schema.Literals(["am", "pm"])),
          })
        )
      ),
    })
  ),
});

const itemFields = {
  title: optionalText,
  servicePosition: Schema.optional(planItemServicePositionSchema),
  length: Schema.optional(Schema.NullOr(nonNegativeInteger)),
  description: optionalText,
  htmlDetails: optionalText,
  songId: optionalNullableId,
  arrangementId: optionalNullableId,
  keyId: optionalNullableId,
  selectedLayoutId: optionalNullableId,
  customArrangementSequence: Schema.optional(mutableArray(requiredId)),
};

export const planItemsCreateInputSchema = Schema.Struct({
  ...planItemsListInputSchema.fields,
  ...itemFields,
  itemType: Schema.optional(Schema.Literals(["header", "item"])),
});

export const planItemsUpdateInputSchema = Schema.Struct({
  ...planItemsListInputSchema.fields,
  ...itemFields,
  itemId: requiredId,
});

export const planItemsDeleteInputSchema = Schema.Struct({
  ...planItemsListInputSchema.fields,
  itemId: requiredId,
});

export const planItemsReorderInputSchema = Schema.Struct({
  ...planItemsListInputSchema.fields,
  sequence: mutableArray(requiredId).check(Schema.isMinLength(1)),
});

export const planItemsSuccessSchema = Schema.Struct({
  success: Schema.Literal(true),
});

export const noteCategoriesInputSchema = Schema.Struct({
  serviceTypeId: requiredId,
});

/** One of the service type's own item note categories, such as Sound. */
export const noteCategorySchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
});

export const planItemsSetNoteInputSchema = Schema.Struct({
  ...planItemsDeleteInputSchema.fields,
  categoryId: requiredId,
  /** The team's whole note; empty removes it. */
  content: Schema.Trim,
});

export const planItemsSetLeaderInputSchema = Schema.Struct({
  ...planItemsDeleteInputSchema.fields,
  leader: Schema.Struct({
    kind: planItemLeaderSchema.fields.kind,
    id: requiredId,
  }),
  leads: Schema.Boolean,
});

const ITEMS = "/service-types/:serviceTypeId/plans/:planId/items";
const PLAN = ["serviceTypeId", "planId"] as const;
const ITEM = ["serviceTypeId", "planId", "itemId"] as const;
const NOTE = [...ITEM, "categoryId"] as const;

export const planItems = planningCenterGroup(
  "planItems",
  read("list", ITEMS, {
    params: planItemsListInputSchema.fields,
    success: mutableArray(planItemSchema),
  }),
  /** What past plans sang, and at which of their services. */
  read.post("pastSongs", "/plans/past-songs", {
    payload: pastSongsInputSchema.fields,
    success: pastSongsSchema,
  }),
  /** A prepared write: reading the song and arrangement may stop; the create always finishes. */
  write.post("create", ITEMS, {
    params: Struct.pick(planItemsCreateInputSchema.fields, PLAN),
    payload: Struct.omit(planItemsCreateInputSchema.fields, PLAN),
    success: planItemSchema,
  }),
  /** A prepared write, as `planItems.create`. */
  write.patch("update", `${ITEMS}/:itemId`, {
    params: Struct.pick(planItemsUpdateInputSchema.fields, ITEM),
    payload: Struct.omit(planItemsUpdateInputSchema.fields, ITEM),
    success: planItemSchema,
  }),
  write.delete("delete", `${ITEMS}/:itemId`, {
    params: planItemsDeleteInputSchema.fields,
    success: planItemsSuccessSchema,
  }),
  /** Sets the whole order; `order` is fixed text, never an item id. */
  write.put("reorder", `${ITEMS}/order`, {
    params: Struct.pick(planItemsReorderInputSchema.fields, PLAN),
    payload: Struct.omit(planItemsReorderInputSchema.fields, PLAN),
    success: planItemsSuccessSchema,
  }),
  /** The categories an item's notes can go under, in the church's own order. */
  read("noteCategories", "/service-types/:serviceTypeId/note-categories", {
    params: noteCategoriesInputSchema.fields,
    success: mutableArray(noteCategorySchema),
  }),
  /** Sets one team's note on an item, adding, changing or removing it. Null once removed. */
  write.put("setNote", `${ITEMS}/:itemId/notes/:categoryId`, {
    params: Struct.pick(planItemsSetNoteInputSchema.fields, NOTE),
    payload: Struct.omit(planItemsSetNoteInputSchema.fields, NOTE),
    success: Schema.NullOr(planItemNoteSchema),
  }),
  /** Puts one leader on an item or takes them off, and answers with everyone who leads it. */
  write.put("setLeader", `${ITEMS}/:itemId/leader`, {
    params: Struct.pick(planItemsSetLeaderInputSchema.fields, ITEM),
    payload: Struct.omit(planItemsSetLeaderInputSchema.fields, ITEM),
    success: mutableArray(planItemLeaderSchema),
  })
);

export type PlanItemsListInput = typeof planItemsListInputSchema.Type;
export type PastSongsInput = typeof pastSongsInputSchema.Type;
export type PastSongs = typeof pastSongsSchema.Type;
export type PlanItemsCreateInput = typeof planItemsCreateInputSchema.Type;
export type PlanItemsUpdateInput = typeof planItemsUpdateInputSchema.Type;
export type PlanItemsDeleteInput = typeof planItemsDeleteInputSchema.Type;
export type NoteCategory = typeof noteCategorySchema.Type;
export type PlanItemsSetNoteInput = typeof planItemsSetNoteInputSchema.Type;
export type PlanItemsSetLeaderInput = typeof planItemsSetLeaderInputSchema.Type;
export type PlanItemsReorderInput = typeof planItemsReorderInputSchema.Type;
