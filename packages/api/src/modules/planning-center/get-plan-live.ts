import {
  getSingleRelationshipId,
  toDate,
} from "@pcobooster/api/modules/planning-center/plan-items-shared";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterPlanItemsService } from "@pcobooster/api/planning-center/services/plan-items-service";
import type {
  LiveItemTime,
  PlanLive,
} from "@pcobooster/contracts/http/plan-live";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Clock, Effect } from "effect";

export type LiveItemTimesReader = Pick<
  PlanningCenterPlanItemsService,
  "getLiveItemTimes"
>;

const toLiveItemTime = ({
  attributes,
  relationships,
}: PCResource): LiveItemTime[] => {
  const itemId = getSingleRelationshipId(relationships?.item);
  const planTimeId = getSingleRelationshipId(relationships?.plan_time);
  return itemId === null || planTimeId === null
    ? []
    : [
        {
          itemId,
          planTimeId,
          startedAt: toDate(attributes.live_start_at),
          endedAt: toDate(attributes.live_end_at),
          excluded: attributes.exclude === true,
        },
      ];
};

/** What LIVE has recorded on the plan so far; empty when nobody has opened LIVE. */
export const getPlanLive = (
  serviceTypeId: string,
  planId: string,
  reader: LiveItemTimesReader
): Effect.Effect<PlanLive, PlanningCenterError> =>
  Effect.gen(function* readPlanLive() {
    const resources = yield* reader.getLiveItemTimes(serviceTypeId, planId);
    const now = yield* Clock.currentTimeMillis;
    return {
      readAt: new Date(now),
      itemTimes: resources.flatMap(toLiveItemTime),
    };
  });
