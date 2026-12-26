/** Service types, plans, and the organization, read from Planning Center. */
import { read, write } from "@pcobooster/contracts/http/endpoint";
import { planningCenterGroup } from "@pcobooster/contracts/http/group";
import {
  calendarDate,
  mutableArray,
  finiteNumber,
  nonNegativeInteger,
  requiredId,
} from "@pcobooster/contracts/http/schema";
import { Schema, Struct } from "effect";

export const serviceTypeSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  sequence: finiteNumber,
});

export const planSchema = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  seriesTitle: Schema.optional(Schema.String),
  seriesId: Schema.optional(Schema.NullOr(Schema.String)),
  planningCenterUrl: Schema.optional(Schema.NullOr(Schema.String)),
  createdAt: Schema.Date,
  sortDate: Schema.optional(Schema.Date),
});

export const planPersonNotificationSchema = Schema.Struct({
  prepared: Schema.Boolean,
  sentAt: Schema.NullOr(Schema.String),
  senderName: Schema.NullOr(Schema.String),
});

export const filledPositionPersonSchema = Schema.Struct({
  id: Schema.String,
  planPersonId: Schema.String,
  personId: Schema.optional(Schema.NullOr(Schema.String)),
  name: Schema.String,
  status: Schema.Literals(["pending", "confirmed"]),
  rawStatus: Schema.String,
  photoThumbnailUrl: Schema.optional(Schema.NullOr(Schema.String)),
  assignedTimeIds: Schema.optional(mutableArray(Schema.String)),
  serviceTimeIds: Schema.optional(mutableArray(Schema.String)),
  notification: Schema.NullOr(planPersonNotificationSchema),
});

export const declinedPositionPersonSchema = Schema.Struct({
  planPersonId: Schema.String,
  personId: Schema.String,
  name: Schema.String,
  photoThumbnailUrl: Schema.NullOr(Schema.String),
  reason: Schema.NullOr(Schema.String),
});

export const teamPositionSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  teamId: Schema.String,
  teamName: Schema.optional(Schema.String),
  source: Schema.optional(
    Schema.Literals([
      "team_position",
      "needed_position",
      "plan_member",
      "custom",
    ])
  ),
  neededPositionId: Schema.optional(Schema.String),
  timeId: Schema.optional(Schema.NullOr(Schema.String)),
  timePreferenceOptionId: Schema.optional(Schema.NullOr(Schema.String)),
  neededCount: Schema.optional(finiteNumber),
  filledPendingCount: Schema.optional(finiteNumber),
  filledConfirmedCount: Schema.optional(finiteNumber),
  filledPeople: Schema.optional(mutableArray(filledPositionPersonSchema)),
  declinedPeople: Schema.optional(mutableArray(declinedPositionPersonSchema)),
});

export const teamPositionGroupSchema = Schema.Struct({
  teamId: Schema.String,
  teamName: Schema.String,
  splitByTime: Schema.optional(Schema.Boolean),
  positions: mutableArray(teamPositionSchema),
});

export const plansInputSchema = Schema.Struct({ serviceTypeId: requiredId });

export const planInputSchema = Schema.Struct({
  ...plansInputSchema.fields,
  planId: requiredId,
});

export const adjacentPlansInputSchema = Schema.Struct({
  ...planInputSchema.fields,
  direction: Schema.Literals(["previous", "next"]),
});

export const teamPositionsInputSchema = Schema.Struct({
  ...plansInputSchema.fields,
  planId: requiredId,
  seriesId: Schema.optional(requiredId),
});

/** One page of all of a service type's plans, upcoming ones included, latest first. */
export const planHistoryPageSchema = Schema.Struct({
  plans: mutableArray(planSchema),
  /** Where the next, earlier page starts; null after the first plan. */
  nextOffset: Schema.NullOr(nonNegativeInteger),
});

export const planTemplateSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
});

export const createPlanInputSchema = Schema.Struct({
  ...plansInputSchema.fields,
  /** The new plan's day in the organization's zone. */
  date: calendarDate,
  /** What the order and notes are copied from; omit for an empty order. */
  source: Schema.optional(
    Schema.Struct({
      kind: Schema.Literals(["plan", "template"]),
      id: requiredId,
    })
  ),
});

export const createdPlanSchema = Schema.Struct({
  id: requiredId,
  /**
   * False when the service type has no earlier times to repeat: Planning Center then leaves the
   * plan undated until someone adds a time.
   */
  hasTimes: Schema.Boolean,
});

/** Planning Center refuses longer ones. */
export const PLAN_TITLE_MAX_LENGTH = 100;
export const SERIES_TITLE_MAX_LENGTH = 255;

/** What is left out stays as it is; an empty string clears. */
export const updatePlanInputSchema = Schema.Struct({
  ...planInputSchema.fields,
  title: Schema.optional(
    Schema.Trim.check(Schema.isMaxLength(PLAN_TITLE_MAX_LENGTH))
  ),
  seriesTitle: Schema.optional(
    Schema.Trim.check(Schema.isMaxLength(SERIES_TITLE_MAX_LENGTH))
  ),
});

/** The titles as Planning Center saved them; empty when there is none. */
export const planTitlesSchema = Schema.Struct({
  title: Schema.String,
  seriesTitle: Schema.String,
});

/** What leaders wrote on the plan itself under one of the church's categories, such as Parking. */
export const planNoteCategorySchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  notes: mutableArray(
    Schema.Struct({
      id: Schema.String,
      content: Schema.String,
      /** The names of the teams the note is for; empty when it names none. */
      teams: mutableArray(Schema.String),
    })
  ),
});

const PLAN = ["serviceTypeId", "planId"] as const;
const SERVICE_TYPE = ["serviceTypeId"] as const;

export const catalog = planningCenterGroup(
  "catalog",
  read("serviceTypes", "/service-types", {
    success: mutableArray(serviceTypeSchema),
  }),
  read("organization", "/organization", {
    success: Schema.Struct({ timeZone: Schema.String }),
  }),
  read("plans", "/service-types/:serviceTypeId/plans", {
    params: plansInputSchema.fields,
    success: mutableArray(planSchema),
  }),
  /** A bounded org-calendar window for the web Services agenda. */
  read("planWindow", "/service-types/:serviceTypeId/plan-window", {
    params: plansInputSchema.fields,
    query: {
      startDay: calendarDate,
      days: Schema.optional(Schema.Literals(["14", "30"])),
    },
    success: mutableArray(planSchema),
  }),
  read("planHistory", "/service-types/:serviceTypeId/plan-history", {
    params: plansInputSchema.fields,
    query: { offset: Schema.optional(nonNegativeInteger) },
    success: planHistoryPageSchema,
  }),
  read("planTemplates", "/service-types/:serviceTypeId/plan-templates", {
    params: plansInputSchema.fields,
    success: mutableArray(planTemplateSchema),
  }),
  /**
   * Copies an order and notes into a new plan, at the service type's usual times. Never copies
   * or schedules people.
   */
  write.post("createPlan", "/service-types/:serviceTypeId/plans", {
    params: Struct.pick(createPlanInputSchema.fields, SERVICE_TYPE),
    payload: Struct.omit(createPlanInputSchema.fields, SERVICE_TYPE),
    success: createdPlanSchema,
  }),
  /** Null when the plan doesn't exist. */
  read("plan", "/service-types/:serviceTypeId/plans/:planId", {
    params: planInputSchema.fields,
    success: Schema.NullOr(planSchema),
  }),
  write.patch("updatePlan", "/service-types/:serviceTypeId/plans/:planId", {
    params: Struct.pick(updatePlanInputSchema.fields, PLAN),
    payload: Struct.omit(updatePlanInputSchema.fields, PLAN),
    success: planTitlesSchema,
  }),
  /** Undoes `createPlan`: refused for a plan that is no longer new, or has someone on it. */
  write.delete("deleteNewPlan", "/service-types/:serviceTypeId/plans/:planId", {
    params: planInputSchema.fields,
    success: Schema.Struct({ success: Schema.Literal(true) }),
  }),
  /** In the church's own order; empty when the plan has no notes. */
  read("planNotes", "/service-types/:serviceTypeId/plans/:planId/notes", {
    params: planInputSchema.fields,
    success: mutableArray(planNoteCategorySchema),
  }),
  /** Nearest first; empty when the plan doesn't exist or nothing is on that side. */
  read(
    "adjacentPlans",
    "/service-types/:serviceTypeId/plans/:planId/adjacent",
    {
      params: Struct.pick(adjacentPlansInputSchema.fields, PLAN),
      query: Struct.omit(adjacentPlansInputSchema.fields, PLAN),
      success: mutableArray(planSchema),
    }
  ),
  read(
    "teamPositions",
    "/service-types/:serviceTypeId/plans/:planId/team-positions",
    {
      params: Struct.pick(teamPositionsInputSchema.fields, PLAN),
      query: Struct.omit(teamPositionsInputSchema.fields, PLAN),
      success: mutableArray(teamPositionGroupSchema),
    }
  ),
  /** Every team's positions, whether or not a plan uses them. */
  read("positions", "/service-types/:serviceTypeId/positions", {
    params: Struct.pick(plansInputSchema.fields, SERVICE_TYPE),
    success: mutableArray(teamPositionGroupSchema),
  })
);

export type ServiceType = typeof serviceTypeSchema.Type;
export type Plan = typeof planSchema.Type;
export type FilledPositionPerson = typeof filledPositionPersonSchema.Type;
export type PlanPersonNotification = typeof planPersonNotificationSchema.Type;
export type TeamPosition = typeof teamPositionSchema.Type;
export type TeamPositionGroup = typeof teamPositionGroupSchema.Type;
export type PlanHistoryPage = typeof planHistoryPageSchema.Type;
export type PlanTemplate = typeof planTemplateSchema.Type;
export type PlanNoteCategory = typeof planNoteCategorySchema.Type;
export type CreatedPlan = typeof createdPlanSchema.Type;
export type CreatePlanInput = typeof createPlanInputSchema.Type;
export type UpdatePlanInput = typeof updatePlanInputSchema.Type;
export type PlanTitles = typeof planTitlesSchema.Type;
export type PlansInput = typeof plansInputSchema.Type;
export type PlanInput = typeof planInputSchema.Type;
export type AdjacentPlansInput = typeof adjacentPlansInputSchema.Type;
export type TeamPositionsInput = typeof teamPositionsInputSchema.Type;
