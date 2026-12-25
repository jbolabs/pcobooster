import { moduleLog } from "@pcobooster/api/logging";
import { getSingleRelationshipId } from "@pcobooster/api/modules/planning-center/plan-items-shared";
import type {
  PlanningCenterError,
  PlanningCenterPage,
} from "@pcobooster/api/planning-center/core-client";
import { recoverPlanningCenterFailure } from "@pcobooster/api/planning-center/recover-failure";
import { planningCenterRequestsSpent } from "@pcobooster/api/planning-center/request-budget";
import type { PlanningCenterPlanItemsService } from "@pcobooster/api/planning-center/services/plan-items-service";
import type {
  PastSongs,
  PastSongsInput,
} from "@pcobooster/contracts/http/plan-items";
import { isNumber, isString } from "@pcobooster/planning-center-models/json";
import { pastSongsOf } from "@pcobooster/planning-center-models/past-songs";
import type { PastSong } from "@pcobooster/planning-center-models/past-songs";
import { Effect } from "effect";

const log = moduleLog("planning-center/past-songs");

/** A Worker keeps at most 6 connections waiting for response headers. */
const READ_CONCURRENCY = 6;

export interface PastSongsDependencies {
  readonly planItems: Pick<PlanningCenterPlanItemsService, "getPastOrder">;
}

/** Null for an order too long for its page, or without what tells its songs apart. */
const songsOn = ({ data, nextOffset }: PlanningCenterPage) => {
  const isComplete =
    nextOffset === null &&
    data.every(
      ({ attributes, relationships }) =>
        isString(attributes.title) &&
        isNumber(attributes.sequence) &&
        (attributes.item_type !== "song" || relationships?.song !== undefined)
    );
  return isComplete
    ? pastSongsOf(
        data.map(({ id, attributes, relationships }) => ({
          id,
          title: isString(attributes.title) ? attributes.title : "",
          sequence: isNumber(attributes.sequence) ? attributes.sequence : 0,
          itemType: attributes.item_type === "header" ? "header" : "item",
          songId: getSingleRelationshipId(relationships?.song),
        }))
      )
    : null;
};

/**
 * What each past plan sang and at which service, at one request per plan. A plan that is gone or
 * that the person can't open answers null, never an empty order.
 */
export const getPastSongs = (
  plans: PastSongsInput["plans"],
  { planItems }: PastSongsDependencies
): Effect.Effect<PastSongs, PlanningCenterError> =>
  Effect.gen(function* readPastSongs() {
    const read = yield* Effect.forEach(
      plans,
      ({ serviceTypeId, planId }) =>
        planItems.getPastOrder(serviceTypeId, planId).pipe(
          Effect.map(songsOn),
          recoverPlanningCenterFailure({
            kinds: ["not-found", "permission-denied"],
            reason: "A past plan's order can't be opened",
            details: { serviceTypeId, planId },
            fallback: (): PastSong[] | null => null,
          }),
          Effect.map((songs) => ({ planId, songs }))
        ),
      { concurrency: READ_CONCURRENCY }
    );
    yield* log.info("Past songs read", {
      planningCenterRequests: yield* planningCenterRequestsSpent,
      planCount: plans.length,
      unreadableCount: read.filter(({ songs }) => songs === null).length,
    });
    return { plans: read };
  });
