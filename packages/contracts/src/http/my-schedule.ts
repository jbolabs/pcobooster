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

/** One service type's signup sheet: the open spots the person may take. */
export const mySignupSchema = Schema.Struct({
  id: Schema.String,
  serviceTypeId: Schema.String,
  serviceTypeName: Schema.String,
});

export const mySignupsPageSchema = Schema.Struct({
  signups: mutableArray(mySignupSchema),
  nextOffset: Schema.NullOr(nonNegativeInteger),
});

export const openSpotSchema = Schema.Struct({
  id: Schema.String,
  planId: Schema.String,
  /** The first service the spot covers, or the plan's own date. */
  sortDate: Schema.Date,
  serviceTimes: mutableArray(Schema.Date),
  /** "Band · Keys" */
  assignment: Schema.String,
  /** Planning Center found something else at one of the spot's times. */
  hasConflict: Schema.Boolean,
});

export const openSpotsPageSchema = Schema.Struct({
  spots: mutableArray(openSpotSchema),
  nextOffset: Schema.NullOr(nonNegativeInteger),
});

export const signUpInputSchema = Schema.Struct({
  signupId: requiredId,
  spotId: requiredId,
  /** The spot's plan, so the reads that list it are refreshed. */
  serviceTypeId: requiredId,
  planId: requiredId,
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
  }),
  /** One provider page of the service types with spots the person may take. */
  read("signups", "/me/signups", {
    query: pageQuery,
    success: mySignupsPageSchema,
  }),
  /** One provider page of a service type's open spots. */
  read("openSpots", "/me/signups/:signupId/spots", {
    params: { signupId: requiredId },
    query: pageQuery,
    success: openSpotsPageSchema,
  }),
  /** Takes an open spot. Planning Center adds the person to the plan as confirmed. */
  write.post("signUp", "/me/signups/:signupId/spots/:spotId/sign-up", {
    params: Struct.pick(signUpInputSchema.fields, ["signupId", "spotId"]),
    payload: Struct.omit(signUpInputSchema.fields, ["signupId", "spotId"]),
    success: successSchema,
  })
);

export type MyScheduleAnswerInput = typeof myScheduleAnswerInputSchema.Type;
export type MyBlockoutInput = typeof myBlockoutInputSchema.Type;
export type MyBlockout = typeof myBlockoutSchema.Type;
export type MyBlockoutDate = typeof myBlockoutDateSchema.Type;
export type MyBlockoutsPage = typeof myBlockoutsPageSchema.Type;
export type MyBlockoutDatesPage = typeof myBlockoutDatesPageSchema.Type;
export type MySignup = typeof mySignupSchema.Type;
export type MySignupsPage = typeof mySignupsPageSchema.Type;
export type OpenSpot = typeof openSpotSchema.Type;
export type OpenSpotsPage = typeof openSpotsPageSchema.Type;
export type SignUpInput = typeof signUpInputSchema.Type;
