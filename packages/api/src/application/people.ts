import { RequestContext } from "@pcobooster/api/application/context";
import type { ApplicationFault } from "@pcobooster/api/application/errors";
import {
  explainMissingServicesPerson,
  PlanningCenterAccess,
  withPlanningCenterFaults,
} from "@pcobooster/api/application/planning-center-access";
import type { PlanningCenterRequestAccess } from "@pcobooster/api/application/planning-center-access";
import { PlanningCenterCatalog } from "@pcobooster/api/application/planning-center/catalog";
import { OrganizationTimeZone } from "@pcobooster/api/application/planning-center/organization-time-zone";
import { PlanningCenterPeople } from "@pcobooster/api/application/planning-center/people";
import { PlanningCenterPlans } from "@pcobooster/api/application/planning-center/plans";
import { requestPresentationDependencies } from "@pcobooster/api/application/presentation";
import { loadDevBypassIdentity } from "@pcobooster/api/auth/dev-bypass";
import { getPlanningCenterIdentityForAccount } from "@pcobooster/api/auth/planning-center-account-identity";
import { getBlockedTimes } from "@pcobooster/api/modules/planning-center/get-blocked-times";
import { getCandidateDetails } from "@pcobooster/api/modules/planning-center/get-candidate-details";
import type {
  CandidateDetailsBatch,
  CandidateDetailsInput,
} from "@pcobooster/api/modules/planning-center/get-candidate-details";
import {
  getCurrentUserScheduledPlanIds,
  resolveCurrentUserPersonId,
} from "@pcobooster/api/modules/planning-center/get-current-user-scheduled-plans";
import type { CurrentUserIdentityDependencies } from "@pcobooster/api/modules/planning-center/get-current-user-scheduled-plans";
import {
  getMyPastYearPage,
  getMySchedulePage,
} from "@pcobooster/api/modules/planning-center/get-my-schedule";
import { getPastPlans } from "@pcobooster/api/modules/planning-center/get-past-plans";
import {
  getPeopleDashboardActivity as getPeopleDashboardActivityData,
  getPeopleDashboardRoster as getPeopleDashboardRosterData,
} from "@pcobooster/api/modules/planning-center/get-people-dashboard";
import { getPeopleDashboardPerson as getPeopleDashboardPersonDetail } from "@pcobooster/api/modules/planning-center/get-people-dashboard-person";
import { getFutureBlockoutsForPerson } from "@pcobooster/api/modules/planning-center/get-person-blockouts";
import { getPlanWindowHistory } from "@pcobooster/api/modules/planning-center/get-plan-window-history";
import type {
  PlanWindowHistoryBatch,
  PlanWindowHistoryInput,
} from "@pcobooster/api/modules/planning-center/get-plan-window-history";
import { getPositionCandidates } from "@pcobooster/api/modules/planning-center/get-position-candidates";
import type { PositionCandidatesResult } from "@pcobooster/api/modules/planning-center/get-position-candidates";
import { getTeamPositionPeople } from "@pcobooster/api/modules/planning-center/get-team-position-people";
import type { TeamPositions } from "@pcobooster/api/modules/planning-center/get-team-position-people";
import type {
  PeopleDashboardActivityBatch,
  PeopleDashboardPersonDetail,
  PeopleDashboardRoster,
} from "@pcobooster/api/modules/planning-center/people-dashboard-types";
import type { PlanTimesProgress } from "@pcobooster/api/modules/planning-center/people/plan-time-pages";
import {
  presentBlockouts,
  presentCandidateDetails,
  presentDashboardRoster,
  presentDashboardPerson,
  presentPlanWindowHistory,
  presentPositionCandidates,
  getPresentationIdentityMapper,
} from "@pcobooster/api/modules/planning-center/presentation";
import { searchPeople } from "@pcobooster/api/modules/planning-center/search-people";
import type { PeopleSearchResult } from "@pcobooster/api/modules/planning-center/search-people";
import { SONG_HISTORY_DAYS } from "@pcobooster/api/modules/planning-center/song-history";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import { Server } from "@pcobooster/api/server";
import type {
  PeopleBlockedTimesInput,
  PeoplePastPlansInput,
} from "@pcobooster/contracts/http/people";
import type {
  BlockedTimesBatch,
  MyPastYearPage,
  MySchedulePage,
  PastPlansBatch,
} from "@pcobooster/contracts/http/people-schemas";
import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type { Blockout } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

const currentUserIdentityDependencies = Effect.gen(
  function* readCurrentUserIdentityDependencies() {
    const server = yield* Server;
    const { config } = server;
    const dependencies: CurrentUserIdentityDependencies = {
      isDevAuthBypassEnabled: () => config.devAuthBypass,
      loadDevBypassIdentity: async () =>
        await loadDevBypassIdentity(config.localPlanningCenterToken),
      getPlanningCenterIdentityForAccount: async (request, account) =>
        await getPlanningCenterIdentityForAccount(
          server.auth,
          request,
          account
        ),
    };
    return dependencies;
  }
);

/** The signed-in person's Planning Center id; null for demo visitors or when unreadable. */
export const currentUserPersonId = (access: PlanningCenterRequestAccess) =>
  Effect.gen(function* readCurrentUserPersonId() {
    // A demo visitor is not a person in the demo organization.
    if (access.authentication.kind === "demo") {
      return null;
    }
    const { request } = yield* RequestContext;
    return yield* resolveCurrentUserPersonId(
      request,
      access.authentication.account,
      yield* currentUserIdentityDependencies
    );
  });

export const getPeoplePositionCandidates = (input: {
  readonly serviceTypeId: string;
  readonly positionId: string;
  readonly teamId?: string;
  readonly planId: string;
}): Effect.Effect<
  PositionCandidatesResult,
  ApplicationFault,
  | OrganizationTimeZone
  | PlanningCenterAccess
  | PlanningCenterCatalog
  | PlanningCenterPeople
  | Server
> =>
  Effect.gen(function* listPositionCandidates() {
    const peopleService = yield* PlanningCenterPeople;
    const organizationTimeZone = yield* OrganizationTimeZone;
    const result = yield* getPositionCandidates(input, {
      people: peopleService,
      resolveTimeZone: organizationTimeZone,
    });
    return yield* presentPositionCandidates(
      result,
      yield* requestPresentationDependencies
    );
  }).pipe(withPlanningCenterFaults);

export const getPeoplePlanWindowHistory = (
  input: PlanWindowHistoryInput
): Effect.Effect<
  PlanWindowHistoryBatch,
  ApplicationFault,
  | OrganizationTimeZone
  | PlanningCenterAccess
  | PlanningCenterCatalog
  | PlanningCenterPeople
  | PlanningCenterPlans
> =>
  Effect.gen(function* readPlanWindowHistory() {
    const access = yield* PlanningCenterAccess;
    const peopleService = yield* PlanningCenterPeople;
    const catalogService = yield* PlanningCenterCatalog;
    const plansService = yield* PlanningCenterPlans;
    const organizationTimeZone = yield* OrganizationTimeZone;
    const batch = yield* getPlanWindowHistory(input, {
      catalog: catalogService,
      people: peopleService,
      plans: plansService,
      resolveTimeZone: organizationTimeZone,
    });
    return presentPlanWindowHistory(batch, access.presentation);
  }).pipe(withPlanningCenterFaults);

export const getPeopleCandidateDetails = (
  input: CandidateDetailsInput
): Effect.Effect<
  CandidateDetailsBatch,
  ApplicationFault,
  OrganizationTimeZone | PlanningCenterAccess | PlanningCenterPeople
> =>
  Effect.gen(function* readCandidateDetails() {
    const access = yield* PlanningCenterAccess;
    const peopleService = yield* PlanningCenterPeople;
    const organizationTimeZone = yield* OrganizationTimeZone;
    const batch = yield* getCandidateDetails(input, {
      people: peopleService,
      resolveTimeZone: organizationTimeZone,
    });
    return presentCandidateDetails(batch, access.presentation);
  }).pipe(withPlanningCenterFaults);

export const getPeopleBlockedTimes = (
  input: PeopleBlockedTimesInput
): Effect.Effect<
  BlockedTimesBatch,
  ApplicationFault,
  PlanningCenterAccess | PlanningCenterPeople
> =>
  Effect.gen(function* listBlockedTimes() {
    return yield* getBlockedTimes(input, {
      people: yield* PlanningCenterPeople,
    });
  }).pipe(withPlanningCenterFaults);

/** The same reach as a song's history, which these are compared with. */
export const getPeoplePastPlans = (
  input: PeoplePastPlansInput
): Effect.Effect<
  PastPlansBatch,
  ApplicationFault,
  OrganizationTimeZone | PlanningCenterPeople
> =>
  Effect.gen(function* listPastPlans() {
    const organizationTimeZone = yield* OrganizationTimeZone;
    const today = formatCalendarDayInTimeZone(
      new Date(),
      yield* organizationTimeZone
    );
    return yield* getPastPlans(
      input.personIds,
      addCalendarDaysToDayKey(today, -SONG_HISTORY_DAYS),
      { people: yield* PlanningCenterPeople }
    );
  }).pipe(withPlanningCenterFaults);

export const getPeopleSearch = (input: {
  readonly query: string;
}): Effect.Effect<
  PeopleSearchResult[],
  ApplicationFault,
  PlanningCenterAccess | PlanningCenterCatalog | PlanningCenterPeople | Server
> =>
  Effect.gen(function* searchDirectory() {
    const peopleService = yield* PlanningCenterPeople;
    return yield* searchPeople(input.query, 15, {
      people: peopleService,
      getIdentityMapper: getPresentationIdentityMapper(
        yield* requestPresentationDependencies
      ),
    });
  }).pipe(withPlanningCenterFaults);

export const getPeopleBlockouts = (input: {
  readonly personId: string;
}): Effect.Effect<
  Blockout[],
  ApplicationFault,
  PlanningCenterAccess | PlanningCenterPeople
> =>
  Effect.gen(function* listPeopleBlockouts() {
    const access = yield* PlanningCenterAccess;
    const peopleService = yield* PlanningCenterPeople;
    const blockouts = yield* getFutureBlockoutsForPerson(input.personId, {
      peopleService,
    });
    return presentBlockouts(blockouts, access.presentation);
  }).pipe(explainMissingServicesPerson, withPlanningCenterFaults);

export const getPeopleDashboardRoster = (): Effect.Effect<
  PeopleDashboardRoster,
  ApplicationFault,
  | OrganizationTimeZone
  | PlanningCenterAccess
  | PlanningCenterCatalog
  | PlanningCenterPeople
  | RequestContext
  | Server
> =>
  Effect.gen(function* readPeopleDashboardRoster() {
    const access = yield* PlanningCenterAccess;
    const peopleService = yield* PlanningCenterPeople;
    const organizationTimeZone = yield* OrganizationTimeZone;
    const roster = yield* getPeopleDashboardRosterData({
      peopleService,
      resolveTimeZone: organizationTimeZone,
      viewerPersonId: yield* currentUserPersonId(access),
    });
    return yield* presentDashboardRoster(
      roster,
      yield* requestPresentationDependencies
    );
  }).pipe(withPlanningCenterFaults);

export const getPeopleDashboardActivity = (input: {
  readonly personIds: readonly string[];
}): Effect.Effect<
  PeopleDashboardActivityBatch,
  ApplicationFault,
  OrganizationTimeZone | PlanningCenterPeople | PlanningCenterPlans
> =>
  Effect.gen(function* readPeopleDashboardActivity() {
    const peopleService = yield* PlanningCenterPeople;
    const plansService = yield* PlanningCenterPlans;
    const organizationTimeZone = yield* OrganizationTimeZone;
    return yield* getPeopleDashboardActivityData({
      personIds: input.personIds,
      dependencies: {
        peopleService,
        plansService,
        resolveTimeZone: organizationTimeZone,
      },
    });
  }).pipe(withPlanningCenterFaults);

export const getPeopleTeamPositions = (input: {
  readonly teamId: string;
}): Effect.Effect<
  TeamPositions,
  ApplicationFault,
  OrganizationTimeZone | PlanningCenterPeople
> =>
  Effect.gen(function* readPeopleTeamPositions() {
    return yield* getTeamPositionPeople(input.teamId, {
      peopleService: yield* PlanningCenterPeople,
      resolveTimeZone: yield* OrganizationTimeZone,
    });
  }).pipe(withPlanningCenterFaults);

export const getPeopleDashboardPerson = (input: {
  readonly personId: string;
  readonly month?: string;
  readonly continuation?: PlanTimesProgress;
}): Effect.Effect<
  PeopleDashboardPersonDetail,
  ApplicationFault,
  | OrganizationTimeZone
  | PlanningCenterAccess
  | PlanningCenterCatalog
  | PlanningCenterPeople
  | PlanningCenterPlans
  | Server
> =>
  Effect.gen(function* readPeopleDashboardPerson() {
    const peopleService = yield* PlanningCenterPeople;
    const catalogService = yield* PlanningCenterCatalog;
    const plansService = yield* PlanningCenterPlans;
    const organizationTimeZone = yield* OrganizationTimeZone;
    const detail = yield* getPeopleDashboardPersonDetail({
      personId: input.personId,
      month: input.month,
      continuation: input.continuation,
      dependencies: {
        peopleService,
        catalogService,
        plansService,
        resolveTimeZone: organizationTimeZone,
        detailCache: (yield* Server).moduleReadCaches.peopleDashboardPerson,
      },
    });
    return yield* presentDashboardPerson(
      detail,
      yield* requestPresentationDependencies
    );
  }).pipe(explainMissingServicesPerson, withPlanningCenterFaults);

export const getMyScheduledPlans = (): Effect.Effect<
  { readonly planIds: string[] },
  ApplicationFault,
  | OrganizationTimeZone
  | PlanningCenterAccess
  | PlanningCenterPeople
  | RequestContext
  | Server
> =>
  Effect.gen(function* readMyScheduledPlans() {
    const access = yield* PlanningCenterAccess;
    const peopleService = yield* PlanningCenterPeople;
    const organizationTimeZone = yield* OrganizationTimeZone;
    const { request } = yield* RequestContext;
    // A demo visitor is not a person in the demo organization.
    if (access.authentication.kind === "demo") {
      return { planIds: [] };
    }
    const { account } = access.authentication;
    const planIds = yield* getCurrentUserScheduledPlanIds(request, account, {
      ...(yield* currentUserIdentityDependencies),
      peopleService,
      resolveTimeZone: organizationTimeZone,
    });
    return { planIds };
  }).pipe(withPlanningCenterFaults);

/**
 * Reads one page of the signed-in person's own schedules, given who they are and today's date in
 * the congregation's calendar. Null when no person answers to the session, as in the demo.
 */
const readMyPage = <Page>(
  read: (
    personId: string,
    todayKey: string,
    people: PlanningCenterPeople["Service"]
  ) => Effect.Effect<Page, PlanningCenterError>
) =>
  Effect.gen(function* readOwnPage() {
    const access = yield* PlanningCenterAccess;
    if (access.authentication.kind === "demo") {
      return null;
    }
    const { request } = yield* RequestContext;
    const personId = yield* resolveCurrentUserPersonId(
      request,
      access.authentication.account,
      yield* currentUserIdentityDependencies
    );
    if (personId === null) {
      return null;
    }
    const organizationTimeZone = yield* OrganizationTimeZone;
    const orgTimeZone = yield* organizationTimeZone;
    return yield* read(
      personId,
      formatCalendarDayInTimeZone(new Date(), orgTimeZone),
      yield* PlanningCenterPeople
    );
  });

type MyPageServices =
  | OrganizationTimeZone
  | PlanningCenterAccess
  | PlanningCenterPeople
  | RequestContext
  | Server;

export const getMySchedule = (
  offset: number
): Effect.Effect<MySchedulePage, ApplicationFault, MyPageServices> =>
  readMyPage((personId, todayKey, people) =>
    getMySchedulePage(personId, offset, todayKey, people)
  ).pipe(
    Effect.map((page) => page ?? { entries: [], nextOffset: null }),
    withPlanningCenterFaults
  );

/** The same reach as a song's history, which this is compared with. */
export const getMyPastYear = (
  offset: number
): Effect.Effect<MyPastYearPage, ApplicationFault, MyPageServices> =>
  readMyPage((personId, todayKey, people) =>
    getMyPastYearPage(
      personId,
      offset,
      addCalendarDaysToDayKey(todayKey, -SONG_HISTORY_DAYS),
      people
    )
  ).pipe(
    Effect.map((page) => page ?? { entries: [], nextOffset: null }),
    withPlanningCenterFaults
  );
