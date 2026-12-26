import { ensureRequestIsOpen } from "@pcobooster/api/application/context";
import type { ApplicationFault } from "@pcobooster/api/application/errors";
import {
  explainPlanningCenterMissing,
  PlanningCenterAccess,
  planningCenterFault,
  withPlanningCenterFaults,
} from "@pcobooster/api/application/planning-center-access";
import { PlanningCenterCatalog } from "@pcobooster/api/application/planning-center/catalog";
import { PlanningCenterPeople } from "@pcobooster/api/application/planning-center/people";
import { moduleLog } from "@pcobooster/api/logging";
import { adjustNeededPositions } from "@pcobooster/api/modules/planning-center/adjust-needed-positions";
import { forgetPersonDetail } from "@pcobooster/api/modules/planning-center/get-people-dashboard-person";
import {
  matchesScheduleTarget,
  resolveScheduleTarget,
} from "@pcobooster/api/modules/planning-center/schedule-person";
import type { PlanPersonLocation } from "@pcobooster/api/planning-center/services/people-service";
import { Server } from "@pcobooster/api/server";
import { AlreadyScheduled } from "@pcobooster/contracts/faults/already-scheduled";
import { Conflict } from "@pcobooster/contracts/faults/conflict";
import { InvalidInput } from "@pcobooster/contracts/faults/invalid-input";
import { PositionMismatch } from "@pcobooster/contracts/faults/position-mismatch";
import type {
  ScheduleAssignInput,
  ScheduleMoveInput,
  ScheduleRemoveInput,
  ScheduleTradeInput,
  ScheduleUpdateStatusInput,
} from "@pcobooster/contracts/http/schedule";
import {
  HALF_TRADED,
  ON_BOTH_DATES,
} from "@pcobooster/contracts/http/schedule";
import { isString } from "@pcobooster/planning-center-models/json";
import { Effect } from "effect";

import type { RequestContext } from "./context";

const scheduleLog = moduleLog("schedule");

export interface ScheduleAssignmentPreparation {
  readonly target: {
    readonly teamName: string;
    readonly positionName: string;
  };
}

/** After a write that changes someone’s schedule, so their page is read again. */
export const forgetPerson = (
  personId: string | undefined
): Effect.Effect<void, never, PlanningCenterPeople | Server> =>
  Effect.gen(function* forgetDetail() {
    if (personId !== undefined) {
      forgetPersonDetail(
        (yield* Server).moduleReadCaches.peopleDashboardPerson,
        (yield* PlanningCenterPeople).getCacheScope(),
        personId
      );
    }
  });

/** Read-only validation remains in the request's interruptible phase. */
export const prepareScheduledPerson = (
  input: ScheduleAssignInput
): Effect.Effect<
  ScheduleAssignmentPreparation,
  ApplicationFault,
  PlanningCenterCatalog | PlanningCenterPeople
> =>
  Effect.gen(function* preparePerson() {
    const peopleService = yield* PlanningCenterPeople;
    const catalogService = yield* PlanningCenterCatalog;
    const normalizedInput = { ...input, oneOff: input.oneOff ?? false };
    const target = yield* resolveScheduleTarget(normalizedInput, {
      catalog: catalogService,
      people: peopleService,
    });
    return { target };
  }).pipe(withPlanningCenterFaults);

/**
 * Someone else may have removed the plan person in Planning Center since the lineup loaded.
 * That is a stale lineup, not a provider outage.
 */
const reportMissingPlanPerson = explainPlanningCenterMissing(
  "This person is no longer on the plan in Planning Center. Refresh to see the current lineup.",
  "plan-person"
);

/** The plan (preferred) or person a removal or status change addresses the plan person through. */
const planPersonLocation = (
  input: ScheduleRemoveInput
): Effect.Effect<PlanPersonLocation, InvalidInput> => {
  const { serviceTypeId, planId, personId } = input;
  if (serviceTypeId !== undefined && planId !== undefined) {
    return Effect.succeed({ serviceTypeId, planId, personId });
  }
  if (personId !== undefined) {
    return Effect.succeed({ personId });
  }
  return Effect.fail(
    new InvalidInput({
      message:
        "A plan person can only be changed with its plan or person. Refresh and try again.",
    })
  );
};

export const removeScheduledPerson = (
  input: ScheduleRemoveInput
): Effect.Effect<
  { readonly success: true },
  ApplicationFault,
  PlanningCenterCatalog | PlanningCenterPeople | RequestContext | Server
> =>
  Effect.gen(function* removePerson() {
    const peopleService = yield* PlanningCenterPeople;
    const catalogService = yield* PlanningCenterCatalog;
    const location = yield* planPersonLocation(input);
    yield* ensureRequestIsOpen;
    yield* reportMissingPlanPerson(
      peopleService.deletePlanPerson(input.planPersonId, location)
    );
    if (input.serviceTypeId !== undefined && input.planId !== undefined) {
      catalogService.invalidateNeededPositionsCache(
        input.serviceTypeId,
        input.planId
      );
    }
    peopleService.invalidatePlanWindowRosters();
    yield* forgetPerson(input.personId);
    return { success: true as const };
  }).pipe(withPlanningCenterFaults);

/** Says that a replacement got halfway, since the person it replaced is already off the plan. */
const replacementNotAdded = (cause: ApplicationFault): Conflict =>
  new Conflict({
    message:
      `They were taken off, but the new person couldn’t be added. ${cause.message}`.trim(),
    reason: "replacement-not-added",
  });

/**
 * This phase begins at the provider-write boundary. The transport executes it
 * without request-driven interruption so the audit observes its actual result. Someone being
 * replaced comes off first, which reopens their spot for the new person to fill. Someone changing
 * dates leaves the old one last, so a refusal can't leave them on neither.
 */
export const commitScheduledPerson = (
  input: ScheduleAssignInput,
  preparation: ScheduleAssignmentPreparation
): Effect.Effect<
  { readonly success: true; readonly data: { readonly id: string } },
  ApplicationFault,
  | PlanningCenterAccess
  | PlanningCenterCatalog
  | PlanningCenterPeople
  | RequestContext
  | Server
> =>
  Effect.gen(function* commitPerson() {
    const access = yield* PlanningCenterAccess;
    const peopleService = yield* PlanningCenterPeople;
    const catalogService = yield* PlanningCenterCatalog;
    yield* ensureRequestIsOpen;
    const { replaces } = input;
    if (replaces !== undefined) {
      yield* removeScheduledPerson({
        ...replaces,
        serviceTypeId: input.serviceTypeId,
        planId: input.planId,
      });
    }
    // The scheduling transport does not interrupt this provider mutation,
    // so its outcome is audited accurately.
    const created = yield* peopleService
      .createPlanPerson(
        input.serviceTypeId,
        input.personId,
        input.planId,
        input.teamId,
        preparation.target.positionName
      )
      .pipe(
        Effect.catch((error) => {
          if (
            error.message.includes(
              "has already been scheduled for this position"
            )
          ) {
            peopleService.invalidateScheduleReadCaches(input);
            catalogService.invalidateNeededPositionsCache(
              input.serviceTypeId,
              input.planId
            );
            peopleService.invalidatePlanWindowRosters();
            return Effect.fail(
              new AlreadyScheduled({
                message:
                  "Person is already scheduled for this selected plan/team/position",
                details: access.presentation ? undefined : error.message,
              })
            );
          }
          const fault = planningCenterFault(error);
          return Effect.fail(
            replaces === undefined ? fault : replacementNotAdded(fault)
          );
        })
      );

    peopleService.invalidateScheduleReadCaches(input);
    catalogService.invalidateNeededPositionsCache(
      input.serviceTypeId,
      input.planId
    );
    peopleService.invalidatePlanWindowRosters();
    yield* forgetPerson(input.personId);
    const name = created.attributes.team_position_name;
    const createdPositionName = isString(name) ? name : "";

    if (!matchesScheduleTarget(preparation.target, createdPositionName)) {
      return yield* Effect.fail(
        new PositionMismatch({
          message:
            "PlanPerson was created but did not match selected team/position. Please check split-team/time settings in Planning Center.",
          details: {
            selected: {
              teamId: input.teamId,
              teamName: preparation.target.teamName,
              positionId: input.positionId,
              positionName: preparation.target.positionName,
            },
            created: {
              planPersonId: created.id,
              teamPositionName: createdPositionName,
            },
          },
        })
      );
    }

    if (input.leaves !== undefined) {
      yield* removeScheduledPerson({
        ...input.leaves,
        serviceTypeId: input.serviceTypeId,
        personId: input.personId,
      }).pipe(
        Effect.catch((error) =>
          Effect.fail(
            new Conflict({
              message:
                `They were added to the new date, but are still on the old one. ${error.message}`.trim(),
              reason: ON_BOTH_DATES,
            })
          )
        )
      );
    }

    return { success: true as const, data: { id: created.id } };
  });

/** Each date of a trade, as the replacement it is. */
const tradedDates = ({
  first,
  second,
  ...position
}: ScheduleTradeInput): readonly [ScheduleAssignInput, ScheduleAssignInput] => [
  { ...position, ...first, oneOff: false },
  { ...position, ...second, oneOff: false },
];

/** Checks both dates before either changes. */
export const prepareTrade = (
  input: ScheduleTradeInput
): Effect.Effect<
  readonly [ScheduleAssignmentPreparation, ScheduleAssignmentPreparation],
  ApplicationFault,
  PlanningCenterCatalog | PlanningCenterPeople
> => {
  const [first, second] = tradedDates(input);
  return Effect.all([
    prepareScheduledPerson(first),
    prepareScheduledPerson(second),
  ]);
};

/** Changes the first date, then the second, and says so when only the first changed. */
export const commitTrade = (
  input: ScheduleTradeInput,
  [firstTarget, secondTarget]: readonly [
    ScheduleAssignmentPreparation,
    ScheduleAssignmentPreparation,
  ]
): Effect.Effect<
  { readonly success: true },
  ApplicationFault,
  | PlanningCenterAccess
  | PlanningCenterCatalog
  | PlanningCenterPeople
  | RequestContext
  | Server
> =>
  Effect.gen(function* commitBothDates() {
    const [first, second] = tradedDates(input);
    yield* commitScheduledPerson(first, firstTarget);
    yield* commitScheduledPerson(second, secondTarget).pipe(
      Effect.catch((error) =>
        Effect.fail(
          new Conflict({
            message: `Only the first date was traded. ${error.message}`.trim(),
            reason: HALF_TRADED,
          })
        )
      )
    );
    return { success: true as const };
  });

export const updateScheduledPersonStatus = (
  input: ScheduleUpdateStatusInput
): Effect.Effect<
  { readonly success: true },
  ApplicationFault,
  PlanningCenterCatalog | PlanningCenterPeople | RequestContext | Server
> =>
  Effect.gen(function* updateStatus() {
    const peopleService = yield* PlanningCenterPeople;
    const catalogService = yield* PlanningCenterCatalog;
    const location = yield* planPersonLocation(input);
    yield* ensureRequestIsOpen;
    yield* reportMissingPlanPerson(
      peopleService.updatePlanPersonStatus(
        input.planPersonId,
        input.status,
        location
      )
    );
    if (input.serviceTypeId !== undefined && input.planId !== undefined) {
      catalogService.invalidateNeededPositionsCache(
        input.serviceTypeId,
        input.planId
      );
    }
    peopleService.invalidatePlanWindowRosters();
    yield* forgetPerson(input.personId);
    return { success: true as const };
  }).pipe(withPlanningCenterFaults);

/**
 * Puts someone on another position of their team. Planning Center keeps their answer but leaves an
 * open spot at the new position open, unlike an assignment, so this closes one.
 */
export const moveScheduledPerson = (
  input: ScheduleMoveInput
): Effect.Effect<
  { readonly success: true },
  ApplicationFault,
  PlanningCenterCatalog | PlanningCenterPeople | RequestContext | Server
> =>
  Effect.gen(function* movePerson() {
    const peopleService = yield* PlanningCenterPeople;
    const catalogService = yield* PlanningCenterCatalog;
    const { planPersonId, serviceTypeId, planId, personId, positionName } =
      input;
    yield* ensureRequestIsOpen;
    const moved = yield* reportMissingPlanPerson(
      peopleService.movePlanPerson(planPersonId, positionName, {
        serviceTypeId,
        planId,
        personId,
      })
    );
    peopleService.invalidatePlanWindowRosters();
    yield* forgetPerson(personId);
    const name = moved.attributes.team_position_name;
    if (
      !matchesScheduleTarget(
        { teamName: "", positionName },
        isString(name) ? name : ""
      )
    ) {
      return yield* Effect.fail(
        new InvalidInput({
          message: "Planning Center didn’t move them to that position.",
        })
      );
    }
    // They have moved whether or not the spot closes, and the next read shows it if it didn't.
    yield* adjustNeededPositions(
      { ...input, change: "remove" },
      { catalogService }
    ).pipe(
      Effect.catch((error) =>
        scheduleLog.warn("Moved someone without closing the open spot", {
          serviceTypeId,
          planId,
          error: error.message,
        })
      )
    );
    catalogService.invalidateNeededPositionsCache(serviceTypeId, planId);
    return { success: true as const };
  }).pipe(withPlanningCenterFaults);
