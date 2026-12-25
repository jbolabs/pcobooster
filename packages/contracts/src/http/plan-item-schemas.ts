/** Run-sheet item answers. */
import { finiteNumber, mutableArray } from "@pcobooster/contracts/http/schema";
import { Schema } from "effect";

export const planItemSongSchema = Schema.Struct({
  lastScheduledAt: Schema.NullOr(Schema.Date),
  id: Schema.String,
  title: Schema.String,
  author: Schema.String,
  themes: Schema.String,
});

export const planItemArrangementSchema = Schema.Struct({
  archivedAt: Schema.NullOr(Schema.Date),
  id: Schema.String,
  sequence: mutableArray(Schema.String),
  length: Schema.NullOr(finiteNumber),
  name: Schema.String,
  /** Tempo and time signature; absent from answers saved before they were read. */
  bpm: Schema.optional(Schema.NullOr(finiteNumber)),
  meter: Schema.optional(Schema.NullOr(Schema.String)),
});

export const planItemTypeSchema = Schema.Literals([
  "song",
  "header",
  "item",
  "media",
]);

export const planItemServicePositionSchema = Schema.Literals([
  "pre",
  "during",
  "post",
]);

export const planItemKeySchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  startingKey: Schema.NullOr(Schema.String),
  endingKey: Schema.NullOr(Schema.String),
});

export const layoutOptionSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
});

/** A note for one team, such as Sound or Lights, under the church's own category names. */
export const planItemNoteSchema = Schema.Struct({
  id: Schema.String,
  category: Schema.String,
  content: Schema.String,
});

/** Who leads an item: a person, or a position that whoever is scheduled in it leads from. */
export const planItemLeaderSchema = Schema.Struct({
  kind: Schema.Literals(["person", "position"]),
  id: Schema.String,
});

export const planItemSchema = Schema.Struct({
  song: Schema.NullOr(planItemSongSchema),
  arrangement: Schema.NullOr(planItemArrangementSchema),
  id: Schema.String,
  title: Schema.String,
  itemType: planItemTypeSchema,
  sequence: finiteNumber,
  servicePosition: planItemServicePositionSchema,
  length: Schema.NullOr(finiteNumber),
  description: Schema.String,
  htmlDetails: Schema.String,
  customArrangementSequence: mutableArray(Schema.String),
  key: Schema.NullOr(planItemKeySchema),
  layout: Schema.NullOr(layoutOptionSchema),
  /** Absent, like `liveLengths`, from answers saved before they were read. */
  notes: Schema.optional(mutableArray(planItemNoteSchema)),
  /** Seconds the item really took each time Services LIVE ran it, in the order it ran. */
  liveLengths: Schema.optional(mutableArray(finiteNumber)),
  /** Absent, too, from answers saved before they were read. */
  leaders: Schema.optional(mutableArray(planItemLeaderSchema)),
});

export type PlanItemSong = typeof planItemSongSchema.Type;
export type PlanItemArrangement = typeof planItemArrangementSchema.Type;
export type PlanItemType = typeof planItemTypeSchema.Type;
export type PlanItemServicePosition = typeof planItemServicePositionSchema.Type;
export type PlanItemKey = typeof planItemKeySchema.Type;
export type PlanItemNote = typeof planItemNoteSchema.Type;
export type PlanItemLeader = typeof planItemLeaderSchema.Type;
export type LayoutOption = typeof layoutOptionSchema.Type;
export type PlanItem = typeof planItemSchema.Type;
