/** The signed-in person's own requests and blockouts. The server decides whose they are. */
import { read, write } from "@pcobooster/contracts/http/endpoint";
import { planningCenterGroup } from "@pcobooster/contracts/http/group";
import {
  calendarDate,
  mutableArray,
  nonNegativeInteger,
  requiredId,
} from "@pcobooster/contracts/http/schema";
import { Schema, Struct } from "effect";

const MAX_REASON_LENGTH = 255;
const reasonSchema = Schema.optional(
  Schema.Trim.check(Schema.isMaxLength(MAX_REASON_LENGTH))
);

export const myScheduleAnswerInputSchema = Schema.Struct({
  scheduleId: requiredId,
  answer: Schema.Literals(["accept", "decline"]),
  /** Shown to the leader; only a decline carries it. */
  reason: reasonSchema,
  /** The request's plan, so the reads that list it are refreshed. */
  serviceTypeId: requiredId,
  planId: requiredId,
});

export const myBlockoutInputSchema = Schema.Struct({
  /** Whole organization calendar days, both included. */
  startDay: calendarDate,
  endDay: calendarDate,
  reason: reasonSchema,
});

const blockoutDatesFields = {
  id: Schema.String,
  /** Calendar days in the blockout's own time zone, both included. */
  startDay: calendarDate,
  endDay: calendarDate,
  startsAt: Schema.Date,
  endsAt: Schema.Date,
  timeZone: Schema.String,
  allDay: Schema.Boolean,
};

export const myBlockoutSchema = Schema.Struct({
  ...blockoutDatesFields,
  reason: Schema.String,
  /** A repeating blockout's own dates are its first; read the rest with `blockoutDates`. */
  repeats: Schema.Boolean,
});

export const myBlockoutDateSchema = Schema.Struct(blockoutDatesFields);

export const myBlockoutsPageSchema = Schema.Struct({
  blockouts: mutableArray(myBlockoutSchema),
  nextOffset: Schema.NullOr(nonNegativeInteger),
});

export const myBlockoutDatesPageSchema = Schema.Struct({
  dates: mutableArray(myBlockoutDateSchema),
  nextOffset: Schema.NullOr(nonNegativeInteger),
});

const successSchema = Schema.Struct({ success: Schema.Literal(true) });
const pageQuery = { offset: Schema.optional(nonNegativeInteger) };

export const mySchedule = planningCenterGroup(
  "mySchedule",
  /** Answers one of the person's own requests, as Planning Center's My Schedule does. */
  write.post("answer", "/me/schedule/:scheduleId/answer", {
    params: Struct.pick(myScheduleAnswerInputSchema.fields, ["scheduleId"]),
    payload: Struct.omit(myScheduleAnswerInputSchema.fields, ["scheduleId"]),
    success: successSchema,
  }),
  /** One provider page of blockouts that have not ended. */
  read("blockouts", "/me/blockouts", {
    query: pageQuery,
    success: myBlockoutsPageSchema,
  }),
  /** One provider page of a repeating blockout's dates that have not ended. */
  read("blockoutDates", "/me/blockouts/:blockoutId/dates", {
    params: { blockoutId: requiredId },
    query: pageQuery,
    success: myBlockoutDatesPageSchema,
  }),
  /** Planning Center also declines the person's unanswered requests on these days. */
  write.post("addBlockout", "/me/blockouts", {
    payload: myBlockoutInputSchema.fields,
    success: myBlockoutSchema,
  }),
  write.delete("removeBlockout", "/me/blockouts/:blockoutId", {
    params: { blockoutId: requiredId },
    success: successSchema,
  })
);

export type MyScheduleAnswerInput = typeof myScheduleAnswerInputSchema.Type;
export type MyBlockoutInput = typeof myBlockoutInputSchema.Type;
export type MyBlockout = typeof myBlockoutSchema.Type;
export type MyBlockoutDate = typeof myBlockoutDateSchema.Type;
export type MyBlockoutsPage = typeof myBlockoutsPageSchema.Type;
export type MyBlockoutDatesPage = typeof myBlockoutDatesPageSchema.Type;
