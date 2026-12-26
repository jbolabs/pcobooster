import { ensureRequestIsOpen } from "@pcobooster/api/application/context";
import type { RequestContext } from "@pcobooster/api/application/context";
import type { ApplicationFault } from "@pcobooster/api/application/errors";
import {
  PlanningCenterAccess,
  withPlanningCenterFaults,
} from "@pcobooster/api/application/planning-center-access";
import { PlanningCenterCatalog } from "@pcobooster/api/application/planning-center/catalog";
import { OrganizationTimeZone } from "@pcobooster/api/application/planning-center/organization-time-zone";
import { PlanningCenterPeople } from "@pcobooster/api/application/planning-center/people";
import { PlanningCenterPlans } from "@pcobooster/api/application/planning-center/plans";
import { requestPresentationDependencies } from "@pcobooster/api/application/presentation";
import { deleteNewPlan } from "@pcobooster/api/modules/planning-center/delete-new-plan";
import {
  getAdjacentPlans,
  getPlanDetails,
} from "@pcobooster/api/modules/planning-center/get-adjacent-plans";
import type { PlanDirection } from "@pcobooster/api/modules/planning-center/get-adjacent-plans";
import { getPlanNotes } from "@pcobooster/api/modules/planning-center/get-plan-notes";
import { getPlansForServiceType } from "@pcobooster/api/modules/planning-center/get-plans";
import { getServiceTypes } from "@pcobooster/api/modules/planning-center/get-service-types";
import {
  getNeededTeamPositionsForPlan,
  getServiceTypePositions,
} from "@pcobooster/api/modules/planning-center/get-team-positions";
import type { TeamPositionDependencies } from "@pcobooster/api/modules/planning-center/get-team-positions";
import {
  createPlan,
  getPlanHistory,
  getPlanTemplates,
} from "@pcobooster/api/modules/planning-center/new-plan";
import { updatePlanTitles } from "@pcobooster/api/modules/planning-center/plan-titles";
import { presentTeamPositions } from "@pcobooster/api/modules/planning-center/presentation";
import type { Server } from "@pcobooster/api/server";
import type {
  CreatedPlan,
  CreatePlanInput,
  PlanHistoryPage,
  PlanInput,
  PlanNoteCategory,
  PlanTemplate,
  PlanTitles,
  UpdatePlanInput,
} from "@pcobooster/contracts/http/catalog";
import type {
  Plan,
  ServiceType,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

export const getCatalogServiceTypes: Effect.Effect<
  ServiceType[],
  ApplicationFault,
  PlanningCenterCatalog
> = Effect.gen(function* listServiceTypes() {
  const catalogService = yield* PlanningCenterCatalog;
  return yield* withPlanningCenterFaults(getServiceTypes(catalogService));
});

export const getCatalogPlans = (input: {
  readonly serviceTypeId: string;
  readonly startDay?: string;
  readonly days?: "14" | "30";
}): Effect.Effect<
  Plan[],
  ApplicationFault,
  OrganizationTimeZone | PlanningCenterPlans
> =>
  Effect.gen(function* listPlans() {
    const plansService = yield* PlanningCenterPlans;
    const organizationTimeZone = yield* OrganizationTimeZone;
    return yield* withPlanningCenterFaults(
      getPlansForServiceType(
        input.serviceTypeId,
        {
          plansService,
          resolveTimeZone: organizationTimeZone,
        },
        input.startDay,
        input.days === "30" ? 30 : 14
      )
    );
  });

export const getCatalogPlanHistory = (input: {
  readonly serviceTypeId: string;
  readonly offset?: number;
}): Effect.Effect<PlanHistoryPage, ApplicationFault, PlanningCenterPlans> =>
  Effect.gen(function* listPlanHistory() {
    const plansService = yield* PlanningCenterPlans;
    return yield* getPlanHistory(
      input.serviceTypeId,
      input.offset ?? 0,
      plansService
    );
  }).pipe(withPlanningCenterFaults);

export const getCatalogPlanTemplates = (
  serviceTypeId: string
): Effect.Effect<PlanTemplate[], ApplicationFault, PlanningCenterPlans> =>
  Effect.gen(function* listPlanTemplates() {
    const plansService = yield* PlanningCenterPlans;
    return yield* getPlanTemplates(serviceTypeId, plansService);
  }).pipe(withPlanningCenterFaults);

export const createCatalogPlan = (
  input: CreatePlanInput
): Effect.Effect<
  CreatedPlan,
  ApplicationFault,
  PlanningCenterPlans | RequestContext
> =>
  Effect.gen(function* createNewPlan() {
    const plansService = yield* PlanningCenterPlans;
    yield* ensureRequestIsOpen;
    return yield* createPlan(input, plansService);
  }).pipe(withPlanningCenterFaults);

export const deleteCatalogNewPlan = (
  input: PlanInput
): Effect.Effect<
  { readonly success: true },
  ApplicationFault,
  PlanningCenterPlans | RequestContext
> =>
  Effect.gen(function* deletePlan() {
    const plansService = yield* PlanningCenterPlans;
    yield* ensureRequestIsOpen;
    yield* deleteNewPlan(input, plansService);
    return { success: true } as const;
  }).pipe(withPlanningCenterFaults);

export const updateCatalogPlan = (
  input: UpdatePlanInput
): Effect.Effect<
  PlanTitles,
  ApplicationFault,
  PlanningCenterPlans | RequestContext
> =>
  Effect.gen(function* updatePlan() {
    const plansService = yield* PlanningCenterPlans;
    yield* ensureRequestIsOpen;
    return yield* updatePlanTitles(input, plansService);
  }).pipe(withPlanningCenterFaults);

export const getCatalogPlan = (input: {
  readonly serviceTypeId: string;
  readonly planId: string;
}): Effect.Effect<Plan | null, ApplicationFault, PlanningCenterPlans> =>
  Effect.gen(function* getPlan() {
    const plansService = yield* PlanningCenterPlans;
    return yield* withPlanningCenterFaults(
      getPlanDetails(input.serviceTypeId, input.planId, {
        plansService,
      })
    );
  });

/** Notes can name anyone in free text, which no alias covers, so a presentation shows none. */
export const getCatalogPlanNotes = (
  input: PlanInput
): Effect.Effect<
  PlanNoteCategory[],
  ApplicationFault,
  PlanningCenterAccess | PlanningCenterCatalog | PlanningCenterPlans
> =>
  Effect.gen(function* listPlanNotes() {
    const access = yield* PlanningCenterAccess;
    const plansService = yield* PlanningCenterPlans;
    const catalogService = yield* PlanningCenterCatalog;
    return access.presentation
      ? []
      : yield* getPlanNotes(input, { catalogService, plansService });
  }).pipe(withPlanningCenterFaults);

export const getCatalogAdjacentPlans = (input: {
  readonly serviceTypeId: string;
  readonly planId: string;
  readonly direction: PlanDirection;
}): Effect.Effect<
  Plan[],
  ApplicationFault,
  OrganizationTimeZone | PlanningCenterPlans
> =>
  Effect.gen(function* findAdjacentPlans() {
    const plansService = yield* PlanningCenterPlans;
    const organizationTimeZone = yield* OrganizationTimeZone;
    return yield* withPlanningCenterFaults(
      getAdjacentPlans(input.serviceTypeId, input.planId, input.direction, {
        plansService,
        resolveTimeZone: organizationTimeZone,
      })
    );
  });

export const getCatalogOrganization: Effect.Effect<
  { readonly timeZone: string },
  ApplicationFault,
  OrganizationTimeZone
> = Effect.gen(function* getOrganization() {
  const organizationTimeZone = yield* OrganizationTimeZone;
  return {
    timeZone: yield* withPlanningCenterFaults(organizationTimeZone),
  };
});

export const getCatalogTeamPositions = (input: {
  readonly serviceTypeId: string;
  readonly planId: string;
  readonly seriesId?: string;
}): Effect.Effect<
  TeamPositionGroup[],
  ApplicationFault,
  | PlanningCenterAccess
  | PlanningCenterCatalog
  | PlanningCenterPeople
  | PlanningCenterPlans
  | Server
> =>
  Effect.gen(function* getTeamPositions() {
    const peopleService = yield* PlanningCenterPeople;
    const catalogService = yield* PlanningCenterCatalog;
    const plansService = yield* PlanningCenterPlans;
    const dependencies: TeamPositionDependencies = {
      catalogService,
      peopleService,
      plansService,
    };
    const groups = yield* getNeededTeamPositionsForPlan(
      input.serviceTypeId,
      input.planId,
      input.seriesId,
      dependencies
    );
    return yield* presentTeamPositions(
      groups,
      yield* requestPresentationDependencies
    );
  }).pipe(withPlanningCenterFaults);

export const getCatalogPositions = (
  serviceTypeId: string
): Effect.Effect<
  TeamPositionGroup[],
  ApplicationFault,
  PlanningCenterCatalog
> =>
  Effect.gen(function* getPositions() {
    const catalogService = yield* PlanningCenterCatalog;
    return yield* withPlanningCenterFaults(
      getServiceTypePositions(serviceTypeId, catalogService)
    );
  });
