/** What the signed-in person does with their own schedule: answer requests, block out days. */
import { ensureRequestIsOpen } from "@pcobooster/api/application/context";
import { currentUserPersonId } from "@pcobooster/api/application/people";
import {
  explainPlanningCenterMissing,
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
import { Forbidden } from "@pcobooster/contracts/faults/forbidden";
import { InvalidInput } from "@pcobooster/contracts/faults/invalid-input";
import type {
  MyBlockoutDatesPage,
  MyBlockoutInput,
  MyBlockoutsPage,
  MyScheduleAnswerInput,
} from "@pcobooster/contracts/http/my-schedule";
import { Effect } from "effect";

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
          "We couldn’t match this account to a person in Planning Center, so nothing was changed.",
      })
    );
  }
  return personId;
});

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
        explainPlanningCenterMissing(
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
      .pipe(
        explainPlanningCenterMissing(
          "This blockout was already removed.",
          "blockout"
        )
      );
    return success;
  }).pipe(withPlanningCenterFaults);
