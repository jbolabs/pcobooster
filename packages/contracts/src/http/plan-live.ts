/** Where a service is now, while someone runs it in Planning Center's Services LIVE. */
import { read } from "@pcobooster/contracts/http/endpoint";
import { planningCenterGroup } from "@pcobooster/contracts/http/group";
import { mutableArray, requiredId } from "@pcobooster/contracts/http/schema";
import { Schema } from "effect";

/** One item at one of the plan's times, as LIVE recorded it. */
export const liveItemTimeSchema = Schema.Struct({
  itemId: Schema.String,
  planTimeId: Schema.String,
  /** Null until LIVE reaches the item. */
  startedAt: Schema.NullOr(Schema.Date),
  /** Null while the item is on. */
  endedAt: Schema.NullOr(Schema.Date),
  /** Left out at this time, such as a song only the second service sings. */
  excluded: Schema.Boolean,
});

export const planLiveSchema = Schema.Struct({
  /** The server's clock, so a device whose clock is off still counts down correctly. */
  readAt: Schema.Date,
  itemTimes: mutableArray(liveItemTimeSchema),
});

export const planLiveReadInputSchema = Schema.Struct({
  serviceTypeId: requiredId,
  planId: requiredId,
});

export const planLive = planningCenterGroup(
  "planLive",
  read("read", "/service-types/:serviceTypeId/plans/:planId/live", {
    params: planLiveReadInputSchema.fields,
    success: planLiveSchema,
  })
);

export type LiveItemTime = typeof liveItemTimeSchema.Type;
export type PlanLive = typeof planLiveSchema.Type;
export type PlanLiveReadInput = typeof planLiveReadInputSchema.Type;
