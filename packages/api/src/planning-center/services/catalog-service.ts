import { moduleLog } from "@pcobooster/api/logging";
import type {
  PlanningCenterCoreClient,
  PlanningCenterError,
} from "@pcobooster/api/planning-center/core-client";
import { recoverPlanningCenterFailure } from "@pcobooster/api/planning-center/recover-failure";
import { pagesFor } from "@pcobooster/api/planning-center/request-budget";
import { cachedRead } from "@pcobooster/api/planning-center/services/cached-read";
import { PlanningCenterReadCache } from "@pcobooster/api/planning-center/services/read-cache";
import { MAX_SERVICE_TYPES } from "@pcobooster/contracts/http/people-schemas";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

const log = moduleLog("planning-center/catalog");
const SERVICE_TYPES_CACHE_TTL_MS = 5 * 60 * 1000;
const TEAM_POSITIONS_CACHE_TTL_MS = 5 * 60 * 1000;
const NEEDED_POSITIONS_CACHE_TTL_MS = 60 * 1000;

interface ResourceCollection {
  data: PCResource[];
  included: PCResource[];
}

export interface PlanningCenterCatalogServiceCaches {
  readonly serviceTypes: PlanningCenterReadCache<PCResource[]>;
  readonly reads: PlanningCenterReadCache<ResourceCollection>;
}

export const createPlanningCenterCatalogServiceCaches =
  (): PlanningCenterCatalogServiceCaches => ({
    serviceTypes: new PlanningCenterReadCache<PCResource[]>(),
    reads: new PlanningCenterReadCache<ResourceCollection>(),
  });

const cloneResourceResponse = (
  response: ResourceCollection
): ResourceCollection => ({
  data: structuredClone(response.data),
  included: structuredClone(response.included),
});

export class PlanningCenterCatalogService {
  private readonly core: PlanningCenterCoreClient;
  private readonly caches: PlanningCenterCatalogServiceCaches;

  constructor(
    core: PlanningCenterCoreClient,
    caches: PlanningCenterCatalogServiceCaches = createPlanningCenterCatalogServiceCaches()
  ) {
    this.core = core;
    this.caches = caches;
  }

  /** Root Services `Organization` (account settings include `time_zone`). */
  getOrganization(): Effect.Effect<PCResource, PlanningCenterError> {
    return Effect.flatMap(
      this.core.fetchCollection("/services/v2"),
      (response) => {
        const [first] = response.data;
        return first === undefined
          ? Effect.die(
              new Error(
                "Planning Center Services organization response was empty"
              )
            )
          : Effect.succeed(first);
      }
    );
  }

  getServiceTypes(
    params: Record<string, string> = {}
  ): Effect.Effect<PCResource[], PlanningCenterError> {
    return this.core.fetchAll(
      "/services/v2/service_types",
      params,
      pagesFor(MAX_SERVICE_TYPES)
    );
  }

  getServiceTypesCached(
    ttlMs: number = SERVICE_TYPES_CACHE_TTL_MS
  ): Effect.Effect<PCResource[], PlanningCenterError> {
    return cachedRead(
      this.caches.serviceTypes,
      `${this.core.getCacheScope()}:service-types`,
      ttlMs,
      () => this.getServiceTypes({})
    ).pipe(Effect.map((serviceTypes) => structuredClone(serviceTypes)));
  }

  getServiceTypeTeamPositionsWithTeams(
    serviceTypeId: string
  ): Effect.Effect<ResourceCollection, PlanningCenterError> {
    const load = () =>
      this.core
        .fetchCollection(
          `/services/v2/service_types/${serviceTypeId}/team_positions?include=team&per_page=100`
        )
        .pipe(
          Effect.tap((result) =>
            log.info("Team positions fetched", {
              serviceTypeId,
              positionCount: result.data.length,
            })
          ),
          Effect.map((result) => ({
            data: result.data,
            included: result.included ?? [],
          }))
        );
    return cachedRead(
      this.caches.reads,
      this.buildCacheKey("service-type-team-positions", serviceTypeId),
      TEAM_POSITIONS_CACHE_TTL_MS,
      load
    ).pipe(Effect.map(cloneResourceResponse));
  }

  getPlanNeededPositionsWithTeams(
    seriesId: string,
    planId: string
  ): Effect.Effect<ResourceCollection, PlanningCenterError> {
    const load = () =>
      this.core
        .fetchAllWithIncluded(
          `/services/v2/series/${seriesId}/plans/${planId}/needed_positions`,
          { include: "team" },
          5
        )
        .pipe(
          Effect.tap((result) =>
            log.info("Plan needed positions fetched", {
              seriesId,
              planId,
              neededPositionCount: result.data.length,
            })
          )
        );
    return cachedRead(
      this.caches.reads,
      this.buildCacheKey("series-plan-needed-positions", seriesId, planId),
      NEEDED_POSITIONS_CACHE_TTL_MS,
      load
    ).pipe(Effect.map(cloneResourceResponse));
  }

  getServiceTypePlanNeededPositionsWithTeams(
    serviceTypeId: string,
    planId: string
  ): Effect.Effect<ResourceCollection, PlanningCenterError> {
    const load = () =>
      this.core
        .fetchAllWithIncluded(
          `/services/v2/service_types/${serviceTypeId}/plans/${planId}/needed_positions`,
          { include: "team" },
          5
        )
        .pipe(
          Effect.tap((result) =>
            log.info("Service type plan needed positions fetched", {
              serviceTypeId,
              planId,
              neededPositionCount: result.data.length,
            })
          )
        );
    return cachedRead(
      this.caches.reads,
      this.buildCacheKey(
        "service-type-plan-needed-positions",
        serviceTypeId,
        planId
      ),
      NEEDED_POSITIONS_CACHE_TTL_MS,
      load
    ).pipe(Effect.map(cloneResourceResponse));
  }

  /**
   * Opens spots for one of a team's positions, and returns the new record's id. For a team that
   * serves the whole plan: one split by service time was never tried.
   */
  createServiceTypePlanNeededPosition(
    serviceTypeId: string,
    planId: string,
    {
      teamId,
      positionId,
      quantity,
    }: { teamId: string; positionId: string; quantity: number }
  ): Effect.Effect<string, PlanningCenterError> {
    return this.core
      .fetch(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/needed_positions`,
        {
          method: "POST",
          body: {
            data: {
              type: "NeededPosition",
              attributes: { quantity },
              relationships: {
                team: { data: { type: "Team", id: teamId } },
                team_position: {
                  data: { type: "TeamPosition", id: positionId },
                },
              },
            },
          },
        }
      )
      .pipe(
        Effect.map(({ data }) => data.id),
        // A failed answer can still have opened them.
        Effect.ensuring(
          Effect.sync(() => {
            this.invalidateNeededPositionsCache(serviceTypeId, planId);
          })
        )
      );
  }

  /** Sets how many open slots one needed-position record asks for. */
  updateServiceTypePlanNeededPositionQuantity(
    serviceTypeId: string,
    planId: string,
    neededPositionId: string,
    quantity: number
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .fetch(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/needed_positions/${neededPositionId}`,
        {
          method: "PATCH",
          body: {
            data: {
              type: "NeededPosition",
              id: neededPositionId,
              attributes: { quantity },
            },
          },
        }
      )
      .pipe(
        Effect.asVoid,
        Effect.tap(() =>
          Effect.sync(() => {
            this.invalidateNeededPositionsCache(serviceTypeId, planId);
          })
        )
      );
  }

  /** A needed-position record Planning Center no longer has is already deleted. */
  deleteServiceTypePlanNeededPosition(
    serviceTypeId: string,
    planId: string,
    neededPositionId: string
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .request(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/needed_positions/${neededPositionId}`,
        { method: "DELETE" }
      )
      .pipe(
        recoverPlanningCenterFailure({
          kinds: ["not-found"],
          reason: "Needed position not found; it is already deleted",
          details: { planId, neededPositionId },
          fallback: () => null,
        }),
        Effect.asVoid,
        Effect.tap(() =>
          Effect.sync(() => {
            this.invalidateNeededPositionsCache(serviceTypeId, planId);
          })
        )
      );
  }

  invalidateNeededPositionsCache(serviceTypeId: string, planId: string) {
    const scope = this.core.getCacheScope();
    const serviceTypePrefix = [
      scope,
      "service-type-plan-needed-positions",
      encodeURIComponent(serviceTypeId),
      encodeURIComponent(planId),
    ].join(":");
    const seriesPrefix = [scope, "series-plan-needed-positions"].join(":");

    this.caches.reads.deleteWhere(
      (key) => key.startsWith(serviceTypePrefix) || key.startsWith(seriesPrefix)
    );
  }

  private buildCacheKey(namespace: string, ...parts: string[]): string {
    return [
      this.core.getCacheScope(),
      namespace,
      ...parts.map((part) => encodeURIComponent(part)),
    ].join(":");
  }
}
