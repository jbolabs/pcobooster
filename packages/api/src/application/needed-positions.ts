import { ensureRequestIsOpen } from "@pcobooster/api/application/context";
import type { RequestContext } from "@pcobooster/api/application/context";
import type { ApplicationFault } from "@pcobooster/api/application/errors";
import { withPlanningCenterFaults } from "@pcobooster/api/application/planning-center-access";
import { PlanningCenterCatalog } from "@pcobooster/api/application/planning-center/catalog";
import { adjustNeededPositions } from "@pcobooster/api/modules/planning-center/adjust-needed-positions";
import {
  closeSpots,
  openSpots,
} from "@pcobooster/api/modules/planning-center/open-spots";
import type {
  NeededPositionsAdjustInput,
  NeededPositionsCloseInput,
  NeededPositionsOpenInput,
  NeededPositionsOpenOutput,
} from "@pcobooster/contracts/http/needed-positions";
import { Effect } from "effect";

export const adjustPlanNeededPositions = (
  input: NeededPositionsAdjustInput
): Effect.Effect<
  { openCount: number },
  ApplicationFault,
  PlanningCenterCatalog | RequestContext
> =>
  Effect.gen(function* adjustPlanOpenSlots() {
    const catalogService = yield* PlanningCenterCatalog;
    yield* ensureRequestIsOpen;
    return yield* adjustNeededPositions(input, {
      catalogService,
    });
  }).pipe(withPlanningCenterFaults);

/** Opens spots on a plan for positions that have none. */
export const openPlanSpots = (
  input: NeededPositionsOpenInput
): Effect.Effect<
  NeededPositionsOpenOutput,
  ApplicationFault,
  PlanningCenterCatalog | RequestContext
> =>
  Effect.gen(function* openSpotsOnPlan() {
    const catalogService = yield* PlanningCenterCatalog;
    yield* ensureRequestIsOpen;
    return yield* openSpots(input, { catalogService });
  }).pipe(withPlanningCenterFaults);

/** Takes back spots that were just opened. */
export const closePlanSpots = (
  input: NeededPositionsCloseInput
): Effect.Effect<
  { closed: number },
  ApplicationFault,
  PlanningCenterCatalog | RequestContext
> =>
  Effect.gen(function* closeSpotsOnPlan() {
    const catalogService = yield* PlanningCenterCatalog;
    yield* ensureRequestIsOpen;
    return yield* closeSpots(input, { catalogService });
  }).pipe(withPlanningCenterFaults);
