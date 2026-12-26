/** Which positions someone can be scheduled in, and how often. */
import { ensureRequestIsOpen } from "@pcobooster/api/application/context";
import {
  explainMissingServicesPerson,
  explainPlanningCenterDenial,
  withPlanningCenterFaults,
} from "@pcobooster/api/application/planning-center-access";
import { PlanningCenterCatalog } from "@pcobooster/api/application/planning-center/catalog";
import { PlanningCenterPeople } from "@pcobooster/api/application/planning-center/people";
import * as positions from "@pcobooster/api/modules/planning-center/person-positions";
import type { PositionLocation } from "@pcobooster/api/planning-center/services/people-service";
import type { PositionPreference } from "@pcobooster/contracts/http/people-schemas";
import { Effect } from "effect";

const success = { success: true as const };

const changeDenied = explainPlanningCenterDenial(
  "Planning Center didn’t let you change this person’s positions. Ask the team’s leader or a Planning Center administrator."
);

export const readPersonPositions = (personId: string) =>
  Effect.gen(function* readPositions() {
    return yield* positions.getPersonPositions(
      personId,
      yield* PlanningCenterPeople
    );
  }).pipe(explainMissingServicesPerson, withPlanningCenterFaults);

export const addPosition = (personId: string, location: PositionLocation) =>
  Effect.gen(function* addToPosition() {
    const people = yield* PlanningCenterPeople;
    const catalog = yield* PlanningCenterCatalog;
    yield* ensureRequestIsOpen;
    return yield* positions.addPersonPosition(
      personId,
      location,
      people,
      catalog
    );
  }).pipe(changeDenied, withPlanningCenterFaults);

export const updatePosition = (
  personId: string,
  assignmentId: string,
  preference: PositionPreference
) =>
  Effect.gen(function* changePosition() {
    const people = yield* PlanningCenterPeople;
    yield* ensureRequestIsOpen;
    yield* positions.updatePersonPosition(
      personId,
      assignmentId,
      preference,
      people
    );
    return success;
  }).pipe(changeDenied, withPlanningCenterFaults);

export const removePosition = (personId: string, assignmentId: string) =>
  Effect.gen(function* takeOffPosition() {
    const people = yield* PlanningCenterPeople;
    yield* ensureRequestIsOpen;
    yield* positions.removePersonPosition(personId, assignmentId, people);
    return success;
  }).pipe(changeDenied, withPlanningCenterFaults);
