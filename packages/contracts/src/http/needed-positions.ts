/** Open slots for a position on a plan. */
import { write } from "@pcobooster/contracts/http/endpoint";
import { planningCenterGroup } from "@pcobooster/contracts/http/group";
import {
  mutableArray,
  nonNegativeInteger,
  requiredId,
} from "@pcobooster/contracts/http/schema";
import { Schema, Struct } from "effect";

export const neededPositionsAdjustInputSchema = Schema.Struct({
  serviceTypeId: requiredId,
  planId: requiredId,
  teamId: requiredId,
  positionName: requiredId,
  change: Schema.Literals(["add", "remove"]),
  /** How many slots; one when absent. */
  count: Schema.optionalKey(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))
  ),
});

/** The position's open slots after the change. */
export const neededPositionsAdjustOutputSchema = Schema.Struct({
  openCount: nonNegativeInteger,
});

const planFields = { serviceTypeId: requiredId, planId: requiredId };

/** Each position is one write, so a plan with more is opened in several calls. */
export const MAX_POSITIONS_PER_OPEN = 10;

export const neededPositionsOpenInputSchema = Schema.Struct({
  ...planFields,
  positions: Schema.Array(
    Schema.Struct({
      teamId: requiredId,
      positionId: requiredId,
      positionName: requiredId,
      quantity: Schema.Int.check(
        Schema.isBetween({ minimum: 1, maximum: 100 })
      ),
    })
  ).check(Schema.isMinLength(1), Schema.isMaxLength(MAX_POSITIONS_PER_OPEN)),
});

/** A position that already had open spots is left as it was, and is in neither list. */
export const neededPositionsOpenOutputSchema = Schema.Struct({
  /** The records made, whose ids `close` takes back. */
  opened: mutableArray(
    Schema.Struct({ id: Schema.String, positionId: Schema.String })
  ),
  /** The positions Planning Center didn't open. */
  failedPositionIds: mutableArray(Schema.String),
});

export const neededPositionsCloseInputSchema = Schema.Struct({
  ...planFields,
  neededPositionIds: Schema.Array(requiredId).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(MAX_POSITIONS_PER_OPEN)
  ),
});

const PLAN = ["serviceTypeId", "planId"] as const;

export const neededPositions = planningCenterGroup(
  "neededPositions",
  /** Slots more or fewer: an action, so each call is its own adjustment. */
  write.post(
    "adjust",
    "/service-types/:serviceTypeId/plans/:planId/needed-positions/adjustments",
    {
      params: Struct.pick(neededPositionsAdjustInputSchema.fields, PLAN),
      payload: Struct.omit(neededPositionsAdjustInputSchema.fields, PLAN),
      success: neededPositionsAdjustOutputSchema,
    }
  ),
  write.post(
    "open",
    "/service-types/:serviceTypeId/plans/:planId/needed-positions",
    {
      params: planFields,
      payload: Struct.omit(neededPositionsOpenInputSchema.fields, PLAN),
      success: neededPositionsOpenOutputSchema,
    }
  ),
  /** Takes back spots `open` made; one that has been filled since is already gone. */
  write.post(
    "close",
    "/service-types/:serviceTypeId/plans/:planId/needed-positions/closures",
    {
      params: planFields,
      payload: Struct.omit(neededPositionsCloseInputSchema.fields, PLAN),
      success: Schema.Struct({ closed: nonNegativeInteger }),
    }
  )
);

export type NeededPositionsAdjustInput =
  typeof neededPositionsAdjustInputSchema.Type;
export type NeededPositionsOpenInput =
  typeof neededPositionsOpenInputSchema.Type;
export type NeededPositionsOpenOutput =
  typeof neededPositionsOpenOutputSchema.Type;
export type NeededPositionsCloseInput =
  typeof neededPositionsCloseInputSchema.Type;
