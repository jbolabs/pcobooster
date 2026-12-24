/** What the signed-in person does with their own schedule: answer requests, block out days. */
import { ensureRequestIsOpen } from "@pcobooster/api/application/context";
import { currentUserPersonId } from "@pcobooster/api/application/people";
import {
  PlanningCenterAccess,
  withPlanningCenterFaults,
} from "@pcobooster/api/application/planning-center-access";
import { PlanningCenterCatalog } from "@pcobooster/api/application/planning-center/catalog";
import { OrganizationTimeZone } from "@pcobooster/api/application/planning-center/organization-time-zone";
import { PlanningCenterPeople } from "@pcobooster/api/application/planning-center/people";
import {
  addMyBlockout as addBlockout,
  getMyBlockoutDatesPage,
  getMyBlockoutsPage,
} from "@pcobooster/api/modules/planning-center/my-blockouts";
import {
  getMySignupsPage,
  getOpenSpotsPage,
} from "@pcobooster/api/modules/planning-center/my-signups";
import { PlanningCenterApiError } from "@pcobooster/api/planning-center/api-error";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import { Forbidden } from "@pcobooster/contracts/faults/forbidden";
import { InvalidInput } from "@pcobooster/contracts/faults/invalid-input";
import { NotFound } from "@pcobooster/contracts/faults/not-found";
import type {
  MyBlockoutDatesPage,
  MyBlockoutInput,
  MyBlockoutsPage,
  MyScheduleAnswerInput,
  MySignupsPage,
  OpenSpotsPage,
  SignUpInput,
} from "@pcobooster/contracts/http/my-schedule";
import { Effect } from "effect";

const NOT_FOUND_STATUS = 404;

const success = { success: true as const };

const myPersonId = Effect.gen(function* readMyPersonId() {
  return yield* currentUserPersonId(yield* PlanningCenterAccess);
});

/** Writes need a person: a demo visitor, or an account we cannot match to one, has none. */
const requireMyPersonId = Effect.gen(function* requirePersonId() {
  const personId = yield* myPersonId;
  if (personId === null) {
    return yield* Effect.fail(
      new Forbidden({
        message:
          "We couldn't match this account to a person in Planning Center, so nothing was changed.",
      })
    );
  }
  return personId;
});

const reportMissing =
  (message: string, resource: string) =>
  <Value, Requirements>(
    effect: Effect.Effect<Value, PlanningCenterError, Requirements>
  ): Effect.Effect<Value, PlanningCenterError | NotFound, Requirements> =>
    Effect.mapError(effect, (failure) =>
      failure instanceof PlanningCenterApiError &&
      failure.status === NOT_FOUND_STATUS
        ? new NotFound({ message, resource })
        : failure
    );

export const answerMySchedule = (input: MyScheduleAnswerInput) =>
  Effect.gen(function* answerRequest() {
    const peopleService = yield* PlanningCenterPeople;
    const catalogService = yield* PlanningCenterCatalog;
    const personId = yield* requireMyPersonId;
    const { scheduleId, answer, reason, serviceTypeId, planId } = input;
    yield* ensureRequestIsOpen;
    yield* peopleService
      .answerSchedule(
        scheduleId,
        answer,
        answer === "decline" ? reason : undefined,
        { personId, serviceTypeId, planId }
      )
      .pipe(
        reportMissing(
          "This request is no longer on your schedule. Refresh to see what is.",
          "schedule"
        )
      );
    catalogService.invalidateNeededPositionsCache(serviceTypeId, planId);
    peopleService.invalidatePlanWindowRosters();
    return success;
  }).pipe(withPlanningCenterFaults);

export const getMyBlockouts = (offset: number) =>
  Effect.gen(function* readMyBlockouts() {
    const { presentation } = yield* PlanningCenterAccess;
    const peopleService = yield* PlanningCenterPeople;
    const personId = yield* myPersonId;
    if (personId === null) {
      const none: MyBlockoutsPage = { blockouts: [], nextOffset: null };
      return none;
    }
    const orgTimeZone = yield* yield* OrganizationTimeZone;
    const page = yield* getMyBlockoutsPage(
      { personId, offset, orgTimeZone, now: new Date() },
      peopleService
    );
    return presentation
      ? {
          ...page,
          blockouts: page.blockouts.map((blockout) => ({
            ...blockout,
            reason: "",
          })),
        }
      : page;
  }).pipe(withPlanningCenterFaults);

export const getMyBlockoutDates = (blockoutId: string, offset: number) =>
  Effect.gen(function* readMyBlockoutDates() {
    const peopleService = yield* PlanningCenterPeople;
    const personId = yield* myPersonId;
    if (personId === null) {
      const none: MyBlockoutDatesPage = { dates: [], nextOffset: null };
      return none;
    }
    const orgTimeZone = yield* yield* OrganizationTimeZone;
    return yield* getMyBlockoutDatesPage(
      { personId, blockoutId, offset, orgTimeZone, now: new Date() },
      peopleService
    );
  }).pipe(withPlanningCenterFaults);

export const addMyBlockout = (input: MyBlockoutInput) =>
  Effect.gen(function* blockDays() {
    if (input.endDay < input.startDay) {
      return yield* Effect.fail(
        new InvalidInput({ message: "The last day is before the first." })
      );
    }
    const peopleService = yield* PlanningCenterPeople;
    const personId = yield* requireMyPersonId;
    const orgTimeZone = yield* yield* OrganizationTimeZone;
    yield* ensureRequestIsOpen;
    return yield* addBlockout(personId, input, orgTimeZone, peopleService);
  }).pipe(withPlanningCenterFaults);

export const removeMyBlockout = (blockoutId: string) =>
  Effect.gen(function* unblockDays() {
    const peopleService = yield* PlanningCenterPeople;
    const personId = yield* requireMyPersonId;
    yield* ensureRequestIsOpen;
    yield* peopleService
      .deletePersonBlockout(personId, blockoutId)
      .pipe(reportMissing("This blockout was already removed.", "blockout"));
    return success;
  }).pipe(withPlanningCenterFaults);

export const getMySignups = (offset: number) =>
  Effect.gen(function* readMySignups() {
    const peopleService = yield* PlanningCenterPeople;
    const catalogService = yield* PlanningCenterCatalog;
    const personId = yield* myPersonId;
    if (personId === null) {
      const none: MySignupsPage = { signups: [], nextOffset: null };
      return none;
    }
    return yield* getMySignupsPage(personId, offset, {
      people: peopleService,
      catalog: catalogService,
    });
  }).pipe(withPlanningCenterFaults);

export const getMyOpenSpots = (signupId: string, offset: number) =>
  Effect.gen(function* readMyOpenSpots() {
    const peopleService = yield* PlanningCenterPeople;
    const personId = yield* myPersonId;
    if (personId === null) {
      const none: OpenSpotsPage = { spots: [], nextOffset: null };
      return none;
    }
    return yield* getOpenSpotsPage(personId, signupId, offset, peopleService);
  }).pipe(withPlanningCenterFaults);

export const signUpForSpot = (input: SignUpInput) =>
  Effect.gen(function* takeSpot() {
    const peopleService = yield* PlanningCenterPeople;
    const catalogService = yield* PlanningCenterCatalog;
    const personId = yield* requireMyPersonId;
    const { signupId, spotId, serviceTypeId, planId } = input;
    yield* ensureRequestIsOpen;
    yield* peopleService
      .acceptSignupSheet(signupId, spotId, { personId, serviceTypeId, planId })
      .pipe(reportMissing("This spot is no longer open.", "signup"));
    catalogService.invalidateNeededPositionsCache(serviceTypeId, planId);
    peopleService.invalidatePlanWindowRosters();
    return success;
  }).pipe(withPlanningCenterFaults);
