import { moduleLog } from "@pcobooster/api/logging";
import type {
  PlanningCenterCoreClient,
  PlanningCenterError,
  PlanningCenterPage,
} from "@pcobooster/api/planning-center/core-client";
import { cachedRead } from "@pcobooster/api/planning-center/services/cached-read";
import { PlanningCenterReadCache } from "@pcobooster/api/planning-center/services/read-cache";
import {
  liveItemTimesParams,
  pastOrderFieldsParams,
} from "@pcobooster/api/planning-center/sparse-fields";
import {
  isNonEmptyString,
  isNumber,
} from "@pcobooster/planning-center-models/json";
import type { JsonObject } from "@pcobooster/planning-center-models/json";
import { clampPlanItemLength } from "@pcobooster/planning-center-models/plan-item-draft";
import type {
  PCResource,
  PlanItemLeader,
} from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

const log = moduleLog("planning-center/plan-items");
const PLAN_ITEM_INCLUDES =
  "song,arrangement,key,item_notes,item_times,item_assignments";

/** A plan that is over is hardly ever changed. */
const PAST_ORDER_CACHE_TTL_MS = 60 * 60 * 1000;

interface PlanItemsResponse {
  data: PCResource[];
  included: PCResource[];
}

interface PlanItemResponse {
  data: PCResource;
  included: PCResource[];
}

export interface PlanItemAddress {
  readonly serviceTypeId: string;
  readonly planId: string;
  readonly itemId: string;
}

/** A plan-item update must explicitly preserve or clear its duration. */
export type PlanItemUpdateAttributes = JsonObject & {
  readonly length: number | null;
};

const buildItemPayload = (attributes: JsonObject, id?: string) => {
  const safeAttributes = { ...attributes };
  if (attributes.item_type === "header" || attributes.length === null) {
    safeAttributes.length = 0;
  } else if (isNumber(attributes.length)) {
    safeAttributes.length = clampPlanItemLength(attributes.length);
  }
  return {
    data: {
      type: "Item",
      ...(isNonEmptyString(id) ? { id } : undefined),
      attributes: safeAttributes,
    },
  };
};

export interface PlanningCenterPlanItemsServiceCaches {
  readonly pastOrders: PlanningCenterReadCache<PlanningCenterPage>;
}

export const createPlanningCenterPlanItemsServiceCaches =
  (): PlanningCenterPlanItemsServiceCaches => ({
    pastOrders: new PlanningCenterReadCache<PlanningCenterPage>(),
  });

export class PlanningCenterPlanItemsService {
  private readonly core: PlanningCenterCoreClient;
  private readonly caches: PlanningCenterPlanItemsServiceCaches;

  constructor(
    core: PlanningCenterCoreClient,
    caches: PlanningCenterPlanItemsServiceCaches = createPlanningCenterPlanItemsServiceCaches()
  ) {
    this.core = core;
    this.caches = caches;
  }

  getPlanItems(
    serviceTypeId: string,
    planId: string
  ): Effect.Effect<PlanItemsResponse, PlanningCenterError> {
    // A write may reach another isolate, so an isolate-local list cache cannot
    // provide read-after-write consistency for the run sheet.
    return this.core
      .fetchAllWithIncluded(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/items`,
        { include: PLAN_ITEM_INCLUDES },
        5
      )
      .pipe(
        Effect.tap((result) =>
          log.info("Plan items fetched", {
            serviceTypeId,
            planId,
            itemCount: result.data.length,
          })
        )
      );
  }

  /** The first page of a past plan's titles, headers and songs, which is nearly always all. */
  getPastOrder(
    serviceTypeId: string,
    planId: string
  ): Effect.Effect<PlanningCenterPage, PlanningCenterError> {
    return cachedRead(
      this.caches.pastOrders,
      [
        this.core.getCacheScope(),
        "past-order",
        encodeURIComponent(serviceTypeId),
        encodeURIComponent(planId),
      ].join(":"),
      PAST_ORDER_CACHE_TTL_MS,
      () =>
        this.core.fetchPage(
          `/services/v2/service_types/${serviceTypeId}/plans/${planId}/items`,
          pastOrderFieldsParams,
          0
        )
    );
  }

  /**
   * When LIVE ran each item, per plan time. Read from the items because reading the plan's
   * `live` resource creates records in Planning Center, and following must change nothing.
   */
  getLiveItemTimes(
    serviceTypeId: string,
    planId: string
  ): Effect.Effect<PCResource[], PlanningCenterError> {
    return Effect.map(
      this.core.fetchAllWithIncluded(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/items`,
        { include: "item_times", ...liveItemTimesParams },
        5
      ),
      ({ included }) => included.filter(({ type }) => type === "ItemTime")
    );
  }

  getPlanItem(
    serviceTypeId: string,
    planId: string,
    itemId: string
  ): Effect.Effect<PlanItemResponse, PlanningCenterError> {
    return Effect.map(
      this.core.fetch(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/items/${itemId}?include=${PLAN_ITEM_INCLUDES}`
      ),
      (response) => ({
        data: response.data,
        included: response.included ?? [],
      })
    );
  }

  createPlanItem(
    serviceTypeId: string,
    planId: string,
    attributes: JsonObject
  ): Effect.Effect<PlanItemResponse, PlanningCenterError> {
    return this.core
      .fetch(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/items?include=song,arrangement,key`,
        { method: "POST", body: buildItemPayload(attributes) }
      )
      .pipe(
        Effect.map((response) => ({
          data: response.data,
          included: response.included ?? [],
        }))
      );
  }

  updatePlanItem(
    serviceTypeId: string,
    planId: string,
    itemId: string,
    attributes: PlanItemUpdateAttributes
  ): Effect.Effect<PlanItemResponse, PlanningCenterError> {
    return this.core
      .fetch(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/items/${itemId}?include=${PLAN_ITEM_INCLUDES}`,
        { method: "PATCH", body: buildItemPayload(attributes, itemId) }
      )
      .pipe(
        Effect.map((response) => ({
          data: response.data,
          included: response.included ?? [],
        }))
      );
  }

  deletePlanItem(
    serviceTypeId: string,
    planId: string,
    itemId: string
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .request(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/items/${itemId}`,
        { method: "DELETE" }
      )
      .pipe(Effect.asVoid);
  }

  reorderPlanItems(
    serviceTypeId: string,
    planId: string,
    sequence: string[]
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .request(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/item_reorder`,
        {
          method: "POST",
          body: {
            data: {
              type: "PlanItemReorder",
              attributes: { sequence },
            },
          },
        }
      )
      .pipe(Effect.asVoid);
  }

  /** The service type's item note categories, deleted ones left out. */
  getNoteCategories(
    serviceTypeId: string
  ): Effect.Effect<PCResource[], PlanningCenterError> {
    return this.core.fetchAll(
      `/services/v2/service_types/${serviceTypeId}/item_note_categories`,
      {},
      1
    );
  }

  /** Planning Center takes a note's category only when the note is made. */
  createItemNote(
    { serviceTypeId, planId, itemId }: PlanItemAddress,
    categoryId: string,
    content: string
  ): Effect.Effect<PCResource, PlanningCenterError> {
    return Effect.map(
      this.core.fetch(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/items/${itemId}/item_notes`,
        {
          method: "POST",
          body: {
            data: {
              type: "ItemNote",
              attributes: { content, item_note_category_id: categoryId },
            },
          },
        }
      ),
      ({ data }) => data
    );
  }

  updateItemNote(
    { serviceTypeId, planId, itemId }: PlanItemAddress,
    noteId: string,
    content: string
  ): Effect.Effect<PCResource, PlanningCenterError> {
    return Effect.map(
      this.core.fetch(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/items/${itemId}/item_notes/${noteId}`,
        {
          method: "PATCH",
          body: {
            data: { type: "ItemNote", id: noteId, attributes: { content } },
          },
        }
      ),
      ({ data }) => data
    );
  }

  deleteItemNote(
    { serviceTypeId, planId, itemId }: PlanItemAddress,
    noteId: string
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .request(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/items/${itemId}/item_notes/${noteId}`,
        { method: "DELETE" }
      )
      .pipe(Effect.asVoid);
  }

  /** Not in Planning Center's API reference; tried on the sandbox church on 2026-12-26. */
  createItemAssignment(
    { serviceTypeId, planId, itemId }: PlanItemAddress,
    { kind, id }: PlanItemLeader
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .request(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/items/${itemId}/item_assignments`,
        {
          method: "POST",
          body: {
            data: {
              type: "ItemAssignment",
              attributes: {
                assignable_type: kind === "person" ? "Person" : "TeamPosition",
                assignable_id: id,
              },
            },
          },
        }
      )
      .pipe(Effect.asVoid);
  }

  deleteItemAssignment(
    { serviceTypeId, planId, itemId }: PlanItemAddress,
    assignmentId: string
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .request(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/items/${itemId}/item_assignments/${assignmentId}`,
        { method: "DELETE" }
      )
      .pipe(Effect.asVoid);
  }
}
