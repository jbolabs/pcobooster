import { getPlanningCenterAccessSnapshot } from "@pcobooster/api/application/access";
import {
  createCatalogPlan,
  deleteCatalogNewPlan,
  getCatalogAdjacentPlans,
  getCatalogOrganization,
  getCatalogPlanHistory,
  getCatalogPlan,
  getCatalogPlanNotes,
  getCatalogPlans,
  getCatalogPlanTemplates,
  getCatalogPositions,
  getCatalogServiceTypes,
  getCatalogTeamPositions,
  updateCatalogPlan,
} from "@pcobooster/api/application/catalog";
import { ProductApi } from "@pcobooster/contracts/http/api";
import { Layer } from "effect";
import { HttpApiBuilder } from "effect/http-api";

export const CatalogHandlers = Layer.mergeAll(
  HttpApiBuilder.group(ProductApi, "access", (handlers) =>
    handlers.handle("me", () => getPlanningCenterAccessSnapshot)
  ),
  HttpApiBuilder.group(ProductApi, "catalog", (handlers) =>
    handlers
      .handle("serviceTypes", () => getCatalogServiceTypes)
      .handle("organization", () => getCatalogOrganization)
      .handle("plans", ({ params }) => getCatalogPlans(params))
      .handle("planWindow", ({ params, query }) =>
        getCatalogPlans({ ...params, ...query })
      )
      .handle("planHistory", ({ params, query }) =>
        getCatalogPlanHistory({ ...params, ...query })
      )
      .handle("planTemplates", ({ params }) =>
        getCatalogPlanTemplates(params.serviceTypeId)
      )
      .handle("createPlan", ({ params, payload }) =>
        createCatalogPlan({ ...params, ...payload })
      )
      .handle("deleteNewPlan", ({ params }) => deleteCatalogNewPlan(params))
      .handle("plan", ({ params }) => getCatalogPlan(params))
      .handle("planNotes", ({ params }) => getCatalogPlanNotes(params))
      .handle("updatePlan", ({ params, payload }) =>
        updateCatalogPlan({ ...params, ...payload })
      )
      .handle("adjacentPlans", ({ params, query }) =>
        getCatalogAdjacentPlans({ ...params, ...query })
      )
      .handle("teamPositions", ({ params, query }) =>
        getCatalogTeamPositions({ ...params, ...query })
      )
      .handle("positions", ({ params }) =>
        getCatalogPositions(params.serviceTypeId)
      )
  )
);
