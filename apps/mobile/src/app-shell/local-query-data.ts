/** Validated local data uses the same scoped cache and revocable storage lease as API reads. */
import { planFileSchema } from "@pcobooster/contracts/http/plan-files";
import { seenPlansSchema } from "@pcobooster/planning-center-models/seen-songs";
import { seenTimePlansSchema } from "@pcobooster/planning-center-models/seen-times";
import { Schema } from "effect";

const id = Schema.String.check(
  Schema.isPattern(/^[\w-]+$/u),
  Schema.isMaxLength(160)
);
const label = Schema.String.check(Schema.isMaxLength(300));
const detail = Schema.String.check(Schema.isMaxLength(400));
export const searchRecentSchema = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("query"),
    text: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(80)),
  }),
  Schema.Struct({
    kind: Schema.Literal("plans"),
    id,
    serviceTypeId: id,
    title: label,
    detail,
  }),
  Schema.Struct({
    kind: Schema.Literals(["people", "songs"]),
    id,
    title: label,
    detail,
  }),
]);
export type SearchRecent = typeof searchRecentSchema.Type;
export const peoplePreferencesSchema = Schema.Struct({
  scope: Schema.NullOr(
    Schema.Union([
      Schema.Literals(["mine", "all"]),
      Schema.String.check(
        Schema.isPattern(/^team:[\w-]+$/u),
        Schema.isMaxLength(165)
      ),
    ])
  ),
  view: Schema.Literals(["list", "month", "coverage"]),
});
export type PeoplePreferences = typeof peoplePreferencesSchema.Type;
/** One plan saved for offline use: its songs with a chart here, and its files on the device. */
export const savedSetSchema = Schema.Struct({
  serviceTypeId: id,
  planId: id,
  songIds: Schema.Array(id),
  files: Schema.Array(planFileSchema),
  /** When the set may be cleared, in epoch milliseconds. */
  keepUntil: Schema.Number,
});
export type SavedSet = typeof savedSetSchema.Type;
/** What a service type's last few plans had on each position. */
const usualStaffingSchema = Schema.NullOr(
  Schema.mutable(
    Schema.Array(
      Schema.Struct({
        key: Schema.String,
        filled: Schema.Number,
        asked: Schema.Number,
      })
    )
  )
);
export const localQuerySchemas = {
  "songs.recent": Schema.Array(
    Schema.Struct({ id, title: label, author: label })
  ).check(Schema.isMaxLength(8)),
  "search.recent": Schema.Array(searchRecentSchema).check(
    Schema.isMaxLength(10)
  ),
  "people.preferences": peoplePreferencesSchema,
  "plan.seenSongs": seenPlansSchema,
  "plan.seenTimes": seenTimePlansSchema,
  "plan.usualStaffing": usualStaffingSchema,
  "practice.savedSets": Schema.Array(savedSetSchema),
} satisfies Readonly<Record<string, Schema.Top>>;
