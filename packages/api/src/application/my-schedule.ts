/** Answering one’s own requests, and blocking out days for oneself or for someone else. */
import { ensureRequestIsOpen } from "@pcobooster/api/application/context";
import { currentUserPersonId } from "@pcobooster/api/application/people";
import {
  explainMissingServicesPerson,
  explainPlanningCenterDenial,
  explainPlanningCenterMissing,
  PlanningCenterAccess,
  withPlanningCenterFaults,
} from "@pcobooster/api/application/planning-center-access";
import { PlanningCenterCatalog } from "@pcobooster/api/application/planning-center/catalog";
import { OrganizationTimeZone } from "@pcobooster/api/application/planning-center/organization-time-zone";
import { PlanningCenterPeople } from "@pcobooster/api/application/planning-center/people";
import { forgetPerson } from "@pcobooster/api/application/schedule";
import {
  addWholeDayBlockout,
  getMyBlockoutDatesPage,
  getMyBlockoutsPage,
} from "@pcobooster/api/modules/planning-center/my-blockouts";
import {
  getMySignupsPage,
  getOpenSpotsPage,
} from "@pcobooster/api/modules/planning-center/my-signups";
import { Forbidden } from "@pcobooster/contracts/faults/forbidden";
import { InvalidInput } from "@pcobooster/contracts/faults/invalid-input";
import type {
  MyBlockoutDatesPage,
  BlockDaysInput,
  MyBlockoutsPage,
  MyScheduleAnswerInput,
  MySignupsPage,
  OpenSpotsPage,
  SignUpInput,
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
    yield* forgetPerson(personId);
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

const requireDaysInOrder = ({ startDay, endDay }: BlockDaysInput) =>
  endDay < startDay
    ? Effect.fail(
        new InvalidInput({ message: "The last day is before the first." })
      )
    : Effect.void;

const blockWholeDays = (personId: string, input: BlockDaysInput) =>
  Effect.gen(function* blockDaysOf() {
    const peopleService = yield* PlanningCenterPeople;
    const orgTimeZone = yield* yield* OrganizationTimeZone;
    yield* ensureRequestIsOpen;
    const blockout = yield* addWholeDayBlockout(
      personId,
      input,
      orgTimeZone,
      peopleService
    );
    yield* forgetPerson(personId);
    return blockout;
  });

const unblock = (personId: string, blockoutId: string) =>
  Effect.gen(function* unblockDaysOf() {
    const peopleService = yield* PlanningCenterPeople;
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
  });

export const addMyBlockout = (input: BlockDaysInput) =>
  Effect.gen(function* blockDays() {
    yield* requireDaysInOrder(input);
    return yield* blockWholeDays(yield* requireMyPersonId, input);
  }).pipe(withPlanningCenterFaults);

export const removeMyBlockout = (blockoutId: string) =>
  Effect.gen(function* unblockDays() {
    return yield* unblock(yield* requireMyPersonId, blockoutId);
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
      .pipe(
        explainPlanningCenterMissing("This spot is no longer open.", "signup")
      );
    catalogService.invalidateNeededPositionsCache(serviceTypeId, planId);
    peopleService.invalidatePlanWindowRosters();
    return success;
  }).pipe(withPlanningCenterFaults);

const blockoutsDenied = explainPlanningCenterDenial(
  "Planning Center didn’t let you change this person’s blockouts. They can do it themselves, or ask a Planning Center administrator."
);

/** Blocks days for anyone the account may schedule; Planning Center decides who that is. */
export const addPersonBlockout = (personId: string, input: BlockDaysInput) =>
  Effect.gen(function* blockDaysForPerson() {
    yield* requireDaysInOrder(input);
    const { id, startsAt, endsAt, timeZone, reason } = yield* blockWholeDays(
      personId,
      input
    );
    return {
      id,
      reason,
      startsAt,
      endsAt,
      description: "",
      share: false,
      timeZone,
    };
  }).pipe(
    blockoutsDenied,
    explainMissingServicesPerson,
    withPlanningCenterFaults
  );

export const removePersonBlockout = (personId: string, blockoutId: string) =>
  unblock(personId, blockoutId).pipe(blockoutsDenied, withPlanningCenterFaults);
