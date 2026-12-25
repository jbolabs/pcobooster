import {
  planNoteCategorySchema,
  planSchema,
  teamPositionGroupSchema,
} from "@pcobooster/contracts/http/catalog";
import { planItemSchema } from "@pcobooster/contracts/http/plan-item-schemas";
import { planTimeSchema } from "@pcobooster/contracts/http/plan-time-schemas";
import { mutableArray } from "@pcobooster/contracts/http/schema";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import type { Schema } from "effect";

import { createSavedAnswerCache } from "@/lib/saved-answer-cache";
import type { SavedAnswer } from "@/lib/stored-json";

type PlanPartId = string | null;

const idOf = (serviceTypeId: PlanPartId, planId: PlanPartId): string =>
  `${serviceTypeId ?? ""}:${planId ?? ""}`;

/** One part of a plan, saved per plan. Writes to it must call `clear`. */
const createPlanPartCache = <Data, Encoded>(
  name: string,
  schema: Schema.Codec<Data, Encoded>
) => {
  const cache = createSavedAnswerCache(name, schema);
  return {
    read: (serviceTypeId: PlanPartId, planId: PlanPartId) =>
      cache.read(idOf(serviceTypeId, planId)),
    write: (serviceTypeId: string, planId: string, data: Data) => {
      cache.write(idOf(serviceTypeId, planId), data);
    },
    clear: cache.clear,
  };
};

export const savedPlanItems = createPlanPartCache(
  "plan-items-v1",
  mutableArray(planItemSchema)
);

export const savedPlanTimes = createPlanPartCache(
  "plan-times-v1",
  mutableArray(planTimeSchema)
);

/** Nothing here writes notes, so nothing clears them. */
export const savedPlanNotes = createPlanPartCache(
  "plan-notes-v1",
  mutableArray(planNoteCategorySchema)
);

export const savedPlanDetails = createPlanPartCache(
  "plan-details-v1",
  planSchema
);

const teamPositions = createPlanPartCache(
  "team-positions-v1",
  mutableArray(teamPositionGroupSchema)
);

/**
 * A plan's roster. People answer requests while nobody here is looking, so a saved roster is
 * only ever shown while a new one loads: it always reads as stale.
 */
export const savedTeamPositions = {
  ...teamPositions,
  read: (
    serviceTypeId: PlanPartId,
    planId: PlanPartId
  ): SavedAnswer<TeamPositionGroup[]> | undefined => {
    const saved = teamPositions.read(serviceTypeId, planId);
    return saved === undefined ? undefined : { ...saved, savedAt: 0 };
  },
};
