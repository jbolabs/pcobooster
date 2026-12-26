import { buildPlanningCenterUrl } from "@pcobooster/api/planning-center/core-client";
import type {
  PlanningCenterCoreClient,
  PlanningCenterError,
  PlanningCenterPage,
} from "@pcobooster/api/planning-center/core-client";
import { PlanningCenterPaginationError } from "@pcobooster/api/planning-center/pagination-error";
import { recoverPlanningCenterFailure } from "@pcobooster/api/planning-center/recover-failure";
import { cachedRead } from "@pcobooster/api/planning-center/services/cached-read";
import {
  PlanningCenterReadCache,
  stableParams,
} from "@pcobooster/api/planning-center/services/read-cache";
import {
  personScheduleFieldsParams,
  planRosterFieldsParams,
  positionAssignmentFieldsParams,
  teamDirectoryFieldsParams,
} from "@pcobooster/api/planning-center/sparse-fields";
import {
  isNonEmptyString,
  isString,
} from "@pcobooster/planning-center-models/json";
import type {
  PCApiResponse,
  PCRelationship,
  PCResource,
  PCResourceIdentifier,
} from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

/** Where Planning Center keeps who can fill a position. */
export interface PositionLocation {
  readonly serviceTypeId: string;
  readonly positionId: string;
}

/** How often someone serves in a position, in Planning Center's words. */
export interface PositionPreference {
  readonly schedulePreference: string;
  /** Weeks of the month (1 to 5), with "Choose Weeks". */
  readonly preferredWeeks: readonly number[];
}

const positionAssignmentsPath = ({
  serviceTypeId,
  positionId,
}: PositionLocation) =>
  `/services/v2/service_types/${serviceTypeId}/team_positions/${positionId}/person_team_position_assignments`;

const ASSIGNMENTS_CACHE_TTL_MS = 5 * 60 * 1000;
const PERSON_READ_CACHE_TTL_MS = 60 * 1000;
/** The selected plan's roster, whose statuses a scheduler acts on. */
const PLAN_TEAM_MEMBERS_CACHE_TTL_MS = 30 * 1000;
/** Rosters around a plan date feed history only, so they may lag a little. */
const PLAN_WINDOW_ROSTER_CACHE_TTL_MS = 5 * 60 * 1000;
/** Rosters of plans that already happened rarely change. */
const SETTLED_PLAN_WINDOW_ROSTER_CACHE_TTL_MS = 30 * 60 * 1000;
/** Volunteers add blockouts rarely. */
const PERSON_BLOCKOUTS_CACHE_TTL_MS = 5 * 60 * 1000;
const PLAN_TIMES_CACHE_TTL_MS = 5 * 60 * 1000;
const PERSON_TEAM_POSITION_ASSIGNMENTS_CACHE_TTL_MS = 5 * 60 * 1000;
const ALL_TEAM_PEOPLE_CACHE_TTL_MS = 5 * 60 * 1000;
const PEOPLE_SEARCH_CACHE_TTL_MS = 60 * 1000;
/** Pages of 100 people `getPlanTeamMembers` reads, at most. */
export const PLAN_ROSTER_MAX_PAGES = 25;
/** 100 teams per page; an organization with more than 1,000 teams is cut off. */
const TEAM_PAGES_MAX = 10;
/** Pages of 100 positions or assignments one team lists, at most. */
const TEAM_ASSIGNMENT_MAX_PAGES = 10;
/** 100 blockouts or plan times per page; nothing lists more than 1,000. */
const COLLECTION_MAX_PAGES = 10;

/** Reads a paged collection to its end, failing past `COLLECTION_MAX_PAGES`. */
export const readEveryPage = (
  readPage: (
    offset: number
  ) => Effect.Effect<PlanningCenterPage, PlanningCenterError>,
  path: string
): Effect.Effect<PCResource[], PlanningCenterError> =>
  Effect.gen(function* readPages() {
    const data: PCResource[] = [];
    let offset: number | null = 0;
    for (let pages = 0; offset !== null; pages += 1) {
      if (pages === COLLECTION_MAX_PAGES) {
        return yield* Effect.fail(
          new PlanningCenterPaginationError({
            reason: "page-limit",
            path,
            pages,
          })
        );
      }
      const page: PlanningCenterPage = yield* readPage(offset);
      data.push(...page.data);
      offset = page.nextOffset;
    }
    return data;
  });

/** One active team: who is on it and who leads it. */
/**
 * Where a plan person can be addressed. Planning Center has no top-level `/plan_people/:id`
 * route (it answers 404), so every plan person write goes through its plan or its person.
 */
export type PlanPersonLocation =
  | {
      readonly serviceTypeId: string;
      readonly planId: string;
      readonly personId?: string;
    }
  | {
      readonly personId: string;
      readonly serviceTypeId?: undefined;
      readonly planId?: undefined;
    };

const planPersonPath = (
  planPersonId: string,
  location: PlanPersonLocation
): string =>
  location.planId === undefined
    ? `/services/v2/people/${location.personId}/plan_people/${planPersonId}`
    : `/services/v2/service_types/${location.serviceTypeId}/plans/${location.planId}/team_members/${planPersonId}`;

export interface TeamRoster {
  id: string;
  name: string;
  /** The team's primary service type, to tell same-named teams apart. */
  serviceTypeName: string | null;
  serviceTypeId: string | null;
  personIds: string[];
  leaderPersonIds: string[];
}

export interface AllTeamPeopleResponse {
  /** Each team member once, in the order teams list them. */
  people: PCResource[];
  included: PCResource[];
  teams: TeamRoster[];
}

interface ResourceCollectionResponse {
  data: PCResource[];
  included: PCResource[];
}

/** The start of a collection; `complete` is false when pages were left unread. */
export interface ResourceCollectionPrefix extends ResourceCollectionResponse {
  complete: boolean;
}

/** Where a plan's own times are listed. */
export interface PlanTimesLocation {
  readonly serviceTypeId: string;
  readonly planId: string;
}

export interface PersonSchedulesOptions {
  /** Also read declined schedules (status `D`). */
  readonly includeDeclined?: boolean;
  /** Read the latest schedules first. */
  readonly newestFirst?: boolean;
}

const personSchedulesParams = (
  after: string,
  { includeDeclined = false, newestFirst = false }: PersonSchedulesOptions
) => ({
  filter: includeDeclined ? "after,with_declined" : "after",
  after,
  include: "plan_times",
  order: newestFirst ? "-starts_at" : "starts_at",
  ...personScheduleFieldsParams,
});

export interface PlanningCenterPeopleServiceCaches {
  readonly people: PlanningCenterReadCache<PCResource>;
  readonly resourceLists: PlanningCenterReadCache<PCResource[]>;
  readonly collections: PlanningCenterReadCache<ResourceCollectionResponse>;
  /** Collections read only from their start, with whether that was all of them. */
  readonly collectionPrefixes: PlanningCenterReadCache<ResourceCollectionPrefix>;
  /** Single pages of collections read page by page. */
  readonly pages: PlanningCenterReadCache<PlanningCenterPage>;
  readonly allTeamPeople: PlanningCenterReadCache<AllTeamPeopleResponse>;
  /** Rosters of the plans around a plan date, read for candidate history. */
  readonly planWindowRosters: PlanningCenterReadCache<ResourceCollectionResponse>;
}

export const createPlanningCenterPeopleServiceCaches =
  (): PlanningCenterPeopleServiceCaches => ({
    people: new PlanningCenterReadCache<PCResource>(),
    resourceLists: new PlanningCenterReadCache<PCResource[]>(),
    collections: new PlanningCenterReadCache<ResourceCollectionResponse>(),
    collectionPrefixes: new PlanningCenterReadCache<ResourceCollectionPrefix>(),
    pages: new PlanningCenterReadCache<PlanningCenterPage>(),
    allTeamPeople: new PlanningCenterReadCache<AllTeamPeopleResponse>(),
    planWindowRosters:
      new PlanningCenterReadCache<ResourceCollectionResponse>(),
  });

const getRelationshipIdentifiers = (
  data: PCRelationship["data"]
): PCResourceIdentifier[] => {
  if (data === undefined || data === null) {
    return [];
  }
  return Array.isArray(data) ? data : [data];
};

const cloneAllTeamPeopleResponse = (
  response: AllTeamPeopleResponse
): AllTeamPeopleResponse => structuredClone(response);

const cloneResourceCollectionResponse = (
  response: ResourceCollectionResponse
): ResourceCollectionResponse => ({
  data: structuredClone(response.data),
  included: structuredClone(response.included),
});

const toResourceCollection = (
  fetched: PCApiResponse<PCResource[]>
): ResourceCollectionResponse => ({
  data: fetched.data,
  included: fetched.included ?? [],
});

const relatedId = (relationship: PCRelationship | undefined) =>
  getRelationshipIdentifiers(relationship?.data)[0]?.id;

interface TeamIncludes {
  peopleById: Map<string, PCResource>;
  leaderPersonIdByLeaderId: Map<string, string>;
  serviceTypeNameById: Map<string, string>;
}

const indexTeamIncludes = (included: readonly PCResource[]): TeamIncludes => {
  const indexes: TeamIncludes = {
    peopleById: new Map(),
    leaderPersonIdByLeaderId: new Map(),
    serviceTypeNameById: new Map(),
  };
  for (const resource of included) {
    if (resource.type === "Person") {
      indexes.peopleById.set(resource.id, resource);
      continue;
    }
    const leaderPersonId =
      resource.type === "TeamLeader"
        ? relatedId(resource.relationships?.person)
        : undefined;
    if (isNonEmptyString(leaderPersonId)) {
      indexes.leaderPersonIdByLeaderId.set(resource.id, leaderPersonId);
    }
    if (
      resource.type === "ServiceType" &&
      isNonEmptyString(resource.attributes.name)
    ) {
      indexes.serviceTypeNameById.set(
        resource.id,
        resource.attributes.name.trim()
      );
    }
  }
  return indexes;
};

/** A team's members that were sideloaded, its leaders, and its service type. */
const toTeamRoster = (team: PCResource, includes: TeamIncludes): TeamRoster => {
  const personIds = getRelationshipIdentifiers(
    team.relationships?.people?.data
  ).flatMap(({ id }) => (includes.peopleById.has(id) ? [id] : []));
  const leaderPersonIds = getRelationshipIdentifiers(
    team.relationships?.team_leaders?.data
  ).flatMap(({ id }) => {
    const personId = includes.leaderPersonIdByLeaderId.get(id);
    return personId === undefined ? [] : [personId];
  });
  const serviceTypeId = relatedId(team.relationships?.service_type);
  const name = isString(team.attributes.name)
    ? team.attributes.name.trim()
    : "";
  return {
    id: team.id,
    name: name || "Unnamed team",
    serviceTypeName:
      serviceTypeId === undefined
        ? null
        : (includes.serviceTypeNameById.get(serviceTypeId) ?? null),
    serviceTypeId: serviceTypeId ?? null,
    personIds,
    leaderPersonIds: [...new Set(leaderPersonIds)],
  };
};

/**
 * `teams?include=people,team_leaders,service_types` lists every member and
 * leader of each team in one response (measured: a 65-person team arrives
 * whole), unlike `teams/{id}/people`, which needs one request per team and
 * pages at 25.
 */
const collectTeamPeople = ({
  data: teams,
  included,
}: ResourceCollectionResponse): AllTeamPeopleResponse => {
  const includes = indexTeamIncludes(included);
  const rosters = teams.flatMap((team) =>
    isNonEmptyString(team.attributes.archived_at)
      ? []
      : [toTeamRoster(team, includes)]
  );
  const personIds = new Set(rosters.flatMap((team) => team.personIds));
  const people = [...personIds].flatMap((id) => {
    const person = includes.peopleById.get(id);
    return person === undefined ? [] : [person];
  });
  return { people, included: [], teams: rosters };
};

export class PlanningCenterPeopleService {
  private readonly core: PlanningCenterCoreClient;
  private readonly caches: PlanningCenterPeopleServiceCaches;

  constructor(
    core: PlanningCenterCoreClient,
    caches: PlanningCenterPeopleServiceCaches = createPlanningCenterPeopleServiceCaches()
  ) {
    this.core = core;
    this.caches = caches;
  }

  getPerson(personId: string): Effect.Effect<PCResource, PlanningCenterError> {
    return cachedRead(
      this.caches.people,
      this.buildCacheKey("person", personId),
      PERSON_READ_CACHE_TTL_MS,
      () =>
        Effect.map(
          this.core.fetch(`/services/v2/people/${personId}`),
          (response) => response.data
        )
    ).pipe(Effect.map((person) => structuredClone(person)));
  }

  searchPeopleByName(
    query: string,
    limit = 15
  ): Effect.Effect<PCResource[], PlanningCenterError> {
    const normalizedQuery = query.trim();
    if (!normalizedQuery) {
      return Effect.succeed([]);
    }

    const endpoint = buildPlanningCenterUrl("/people/v2/people", {
      "where[search_name]": normalizedQuery,
      order: "last_name,first_name",
      per_page: String(limit),
    });
    return cachedRead(
      this.caches.resourceLists,
      this.buildCacheKey(
        "people-search",
        normalizedQuery.toLowerCase(),
        String(limit)
      ),
      PEOPLE_SEARCH_CACHE_TTL_MS,
      () =>
        Effect.map(this.core.fetchCollection(endpoint), (response) =>
          response.data.slice(0, limit)
        )
    ).pipe(Effect.map((data) => structuredClone(data)));
  }

  getAllPeople(): Effect.Effect<PCResource[], PlanningCenterError> {
    return cachedRead(
      this.caches.resourceLists,
      this.buildCacheKey("all-people"),
      ALL_TEAM_PEOPLE_CACHE_TTL_MS,
      () =>
        this.core.fetchAll("/people/v2/people", {}, Number.POSITIVE_INFINITY)
    ).pipe(Effect.map((people) => structuredClone(people)));
  }

  getAllPeopleFromTeams(): Effect.Effect<
    AllTeamPeopleResponse,
    PlanningCenterError
  > {
    return cachedRead(
      this.caches.allTeamPeople,
      this.buildCacheKey("all-team-people"),
      ALL_TEAM_PEOPLE_CACHE_TTL_MS,
      () => this.loadAllPeopleFromTeams()
    ).pipe(Effect.map(cloneAllTeamPeopleResponse));
  }

  /** One page of a person's blockouts: one-time ones and repeating ones' parents. */
  getPersonBlockoutsPage(
    personId: string,
    offset: number
  ): Effect.Effect<PlanningCenterPage, PlanningCenterError> {
    return this.cachedPage(
      ["person-blockouts", personId],
      PERSON_BLOCKOUTS_CACHE_TTL_MS,
      offset,
      () =>
        this.core.fetchPage(
          `/services/v2/people/${personId}/blockouts`,
          {},
          offset
        )
    );
  }

  /** Every blockout of a person, read page by page; fails rather than list only some. */
  getPersonBlockouts(
    personId: string
  ): Effect.Effect<PCResource[], PlanningCenterError> {
    return readEveryPage(
      (offset) => this.getPersonBlockoutsPage(personId, offset),
      `/services/v2/people/${personId}/blockouts`
    );
  }

  /** One page of the dates a repeating blockout generated. */
  getPersonBlockoutDatesPage(
    personId: string,
    blockoutId: string,
    offset: number
  ): Effect.Effect<PlanningCenterPage, PlanningCenterError> {
    return this.cachedPage(
      ["person-blockout-dates", personId, blockoutId],
      PERSON_BLOCKOUTS_CACHE_TTL_MS,
      offset,
      () =>
        this.core.fetchPage(
          `/services/v2/people/${personId}/blockouts/${blockoutId}/blockout_dates`,
          {},
          offset
        )
    );
  }

  /** Every date a repeating blockout generated; fails rather than list only some. */
  getPersonBlockoutDates(
    personId: string,
    blockoutId: string
  ): Effect.Effect<PCResource[], PlanningCenterError> {
    return readEveryPage(
      (offset) => this.getPersonBlockoutDatesPage(personId, blockoutId, offset),
      `/services/v2/people/${personId}/blockouts/${blockoutId}/blockout_dates`
    );
  }

  /**
   * Every schedule from `after` (a YYYY-MM-DD day or an ISO instant) onward, with service
   * PlanTimes sideloaded; fails with `PlanningCenterPaginationError` rather than return part of
   * them when more than `maxPages` pages remain. Only a complete read is cached. Rehearsal
   * PlanTimes are listed in `relationships.times` but not sideloaded; callers that need them
   * resolve them within their request budget. Planning Center's default scope returns only
   * future schedules, so the explicit `after` filter is what makes past schedules visible.
   * Declined schedules stay excluded unless `includeDeclined` asks for them (status `D`).
   */
  getPersonSchedulesAfter(
    personId: string,
    after: string,
    maxPages = 3,
    options: PersonSchedulesOptions = {}
  ): Effect.Effect<ResourceCollectionResponse, PlanningCenterError> {
    const params = personSchedulesParams(after, options);
    return cachedRead(
      this.caches.collections,
      this.buildCacheKey(
        "person-schedules",
        personId,
        "after",
        stableParams(params),
        String(maxPages)
      ),
      PERSON_READ_CACHE_TTL_MS,
      () =>
        this.core
          .fetchAllWithIncluded(
            `/services/v2/people/${personId}/schedules`,
            params,
            maxPages
          )
          .pipe(Effect.map(({ data, included }) => ({ data, included })))
    ).pipe(Effect.map(cloneResourceCollectionResponse));
  }

  /**
   * The first `maxPages` pages of the schedules `getPersonSchedulesAfter` reads, for callers
   * whose order puts what they need first; `complete` is false when more pages follow, so the
   * caller decides what the missing tail means. `newestFirst` reads the latest schedules first.
   */
  getPersonSchedulesFirstPages(
    personId: string,
    after: string,
    maxPages: number,
    options: PersonSchedulesOptions = {}
  ): Effect.Effect<ResourceCollectionPrefix, PlanningCenterError> {
    const params = personSchedulesParams(after, options);
    return cachedRead(
      this.caches.collectionPrefixes,
      this.buildCacheKey(
        "person-schedules",
        personId,
        "first-pages",
        stableParams(params),
        String(maxPages)
      ),
      PERSON_READ_CACHE_TTL_MS,
      () =>
        this.core
          .fetchFirstPages(
            `/services/v2/people/${personId}/schedules`,
            params,
            maxPages
          )
          .pipe(
            Effect.map(({ data, included, next }) => ({
              data,
              included,
              complete: next === null,
            }))
          )
    ).pipe(Effect.map((prefix) => structuredClone(prefix)));
  }

  /** One page of this organization's personal assignments from the requested calendar day. */
  getPersonUpcomingSchedulesPage(
    personId: string,
    after: string,
    offset: number
  ): Effect.Effect<PlanningCenterPage, PlanningCenterError> {
    // No per-plan reads: the schedule supplies the card and navigation fields.
    const params = {
      filter: "after,not_across_organizations",
      after,
      order: "starts_at",
      include: "plan_times",
      "fields[Schedule]":
        "status,sort_date,service_type_name,team_name,team_position_name,plan_visible_to_me,can_accept_partial,plan,service_type,plan_times,times",
      "fields[PlanTime]": "starts_at,time_type",
    };
    return this.cachedPage(
      ["person-schedules", personId, "upcoming", stableParams(params)],
      PERSON_READ_CACHE_TTL_MS,
      offset,
      () =>
        this.core.fetchPage(
          `/services/v2/people/${personId}/schedules`,
          params,
          offset
        )
    );
  }

  /** One page of the plans and positions this organization had the person on, newest first. */
  getPersonPlansPage(
    personId: string,
    after: string,
    offset: number
  ): Effect.Effect<PlanningCenterPage, PlanningCenterError> {
    const params = {
      // Declined schedules stay excluded unless `with_declined` asks for them.
      filter: "after,not_across_organizations",
      after,
      order: "-starts_at",
      "fields[Schedule]": "status,team_name,team_position_name,plan",
    };
    return this.cachedPage(
      ["person-schedules", personId, "plans", stableParams(params)],
      PERSON_READ_CACHE_TTL_MS,
      offset,
      () =>
        this.core.fetchPage(
          `/services/v2/people/${personId}/schedules`,
          params,
          offset
        )
    );
  }

  /**
   * One page of the schedules `getPersonSchedulesAfter` reads, cached per page, for reads that
   * go page by page within a request budget and stop once they pass the dates they need.
   */
  getPersonSchedulesPage(
    personId: string,
    after: string,
    offset: number,
    options: PersonSchedulesOptions = {}
  ): Effect.Effect<PlanningCenterPage, PlanningCenterError> {
    const params = personSchedulesParams(after, options);
    return this.cachedPage(
      ["person-schedules", personId, "page", stableParams(params)],
      PERSON_READ_CACHE_TTL_MS,
      offset,
      () =>
        this.core.fetchPage(
          `/services/v2/people/${personId}/schedules`,
          params,
          offset
        )
    );
  }

  /**
   * The person's upcoming plan people with their plans and teams. Unlike schedules, these include
   * requests that were prepared but not sent yet.
   */
  getPersonPlanPeople(
    personId: string
  ): Effect.Effect<ResourceCollectionResponse, PlanningCenterError> {
    return cachedRead(
      this.caches.collections,
      this.buildCacheKey("person-schedules", personId, "plan-people"),
      PERSON_READ_CACHE_TTL_MS,
      () =>
        this.core
          .fetchAllWithIncluded(
            `/services/v2/people/${personId}/plan_people`,
            { include: "plan,team" },
            3
          )
          .pipe(Effect.map(toResourceCollection))
    ).pipe(Effect.map(cloneResourceCollectionResponse));
  }

  /**
   * One page of a plan's PlanTimes, cached per page and shared by everyone on the plan. Read
   * through the service type: Planning Center redirects `/plans/{id}/plan_times`. A plan it
   * does not find (deleted, or in another organization) has no times; every
   * other failure fails the read.
   */
  getPlanPlanTimesPage(
    { serviceTypeId, planId }: PlanTimesLocation,
    offset: number
  ): Effect.Effect<PlanningCenterPage, PlanningCenterError> {
    return this.cachedPage(
      ["plan-plan-times", planId],
      PLAN_TIMES_CACHE_TTL_MS,
      offset,
      () =>
        this.core
          .fetchPage(
            `/services/v2/service_types/${serviceTypeId}/plans/${planId}/plan_times`,
            {},
            offset
          )
          .pipe(
            recoverPlanningCenterFailure({
              kinds: ["not-found"],
              reason: "Plan not found; reading it as having no plan times",
              details: { planId },
              fallback: (): PlanningCenterPage => ({
                data: [],
                included: [],
                nextOffset: null,
              }),
            })
          )
    );
  }

  getPeopleForTeamPosition(
    serviceTypeId: string,
    positionId: string
  ): Effect.Effect<ResourceCollectionResponse, PlanningCenterError> {
    return cachedRead(
      this.caches.collections,
      this.buildCacheKey(
        "team-position-assignments",
        serviceTypeId,
        positionId
      ),
      ASSIGNMENTS_CACHE_TTL_MS,
      () =>
        this.core
          .fetchAllWithIncluded(
            `/services/v2/service_types/${serviceTypeId}/team_positions/${positionId}/person_team_position_assignments`,
            {
              include: "person,team_position",
              ...positionAssignmentFieldsParams,
            },
            10
          )
          .pipe(Effect.map(toResourceCollection))
    ).pipe(Effect.map(cloneResourceCollectionResponse));
  }

  /** Every position on a team, whether or not anyone is assigned to it. */
  getTeamPositions(
    teamId: string
  ): Effect.Effect<ResourceCollectionResponse, PlanningCenterError> {
    return cachedRead(
      this.caches.collections,
      this.buildCacheKey("team-positions", teamId),
      ASSIGNMENTS_CACHE_TTL_MS,
      () =>
        this.core
          .fetchAllWithIncluded(
            `/services/v2/teams/${teamId}/team_positions`,
            {},
            TEAM_ASSIGNMENT_MAX_PAGES
          )
          .pipe(Effect.map(toResourceCollection))
    ).pipe(Effect.map(cloneResourceCollectionResponse));
  }

  /** Every position assignment on a team, across all its positions. */
  getTeamPositionAssignments(
    teamId: string
  ): Effect.Effect<ResourceCollectionResponse, PlanningCenterError> {
    return cachedRead(
      this.caches.collections,
      this.buildCacheKey("team-assignments", teamId),
      ASSIGNMENTS_CACHE_TTL_MS,
      () =>
        this.core
          .fetchAllWithIncluded(
            `/services/v2/teams/${teamId}/person_team_position_assignments`,
            { include: "team_position" },
            TEAM_ASSIGNMENT_MAX_PAGES
          )
          .pipe(Effect.map(toResourceCollection))
    ).pipe(Effect.map(cloneResourceCollectionResponse));
  }

  /** A plan's roster, cached 30 seconds so the statuses a scheduler acts on are fresh. */
  getPlanTeamMembers(
    serviceTypeId: string,
    planId: string
  ): Effect.Effect<ResourceCollectionResponse, PlanningCenterError> {
    return cachedRead(
      this.caches.collections,
      this.buildCacheKey("plan-team-members", serviceTypeId, planId),
      PLAN_TEAM_MEMBERS_CACHE_TTL_MS,
      () => this.loadPlanTeamMembers(serviceTypeId, planId)
    ).pipe(Effect.map(cloneResourceCollectionResponse));
  }

  /**
   * A roster read for history around a plan date: cached 5 minutes, or 30 when the plan already
   * happened (`settled`). Its own key keeps it from standing in for the fresh selected-plan read.
   * Schedule writes clear the plan's copy, and plan time writes clear them all through
   * `invalidatePlanWindowRosters`.
   */
  getPlanWindowRoster(
    serviceTypeId: string,
    planId: string,
    { settled }: { readonly settled: boolean }
  ): Effect.Effect<ResourceCollectionResponse, PlanningCenterError> {
    return cachedRead(
      this.caches.planWindowRosters,
      this.buildCacheKey("plan-window-roster", serviceTypeId, planId),
      settled
        ? SETTLED_PLAN_WINDOW_ROSTER_CACHE_TTL_MS
        : PLAN_WINDOW_ROSTER_CACHE_TTL_MS,
      () => this.loadPlanTeamMembers(serviceTypeId, planId)
    ).pipe(Effect.map(cloneResourceCollectionResponse));
  }

  private loadPlanTeamMembers(
    serviceTypeId: string,
    planId: string
  ): Effect.Effect<ResourceCollectionResponse, PlanningCenterError> {
    return this.core
      .fetchAllWithIncluded(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/team_members`,
        {
          include: "person,team,plan",
          per_page: "100",
          ...planRosterFieldsParams,
        },
        PLAN_ROSTER_MAX_PAGES
      )
      .pipe(Effect.map(toResourceCollection));
  }

  getPersonTeamPositionAssignments(
    personId: string
  ): Effect.Effect<ResourceCollectionResponse, PlanningCenterError> {
    return cachedRead(
      this.caches.collections,
      this.buildCacheKey("person-team-position-assignments", personId),
      PERSON_TEAM_POSITION_ASSIGNMENTS_CACHE_TTL_MS,
      () =>
        this.core
          .fetchCollection(
            `/services/v2/people/${personId}/person_team_position_assignments?include=team_position,team_position.team&per_page=100`
          )
          .pipe(Effect.map(toResourceCollection))
    ).pipe(Effect.map(cloneResourceCollectionResponse));
  }

  /** Lets someone be scheduled in a position from now on; their requests don't change. */
  addPersonPosition(
    personId: string,
    position: PositionLocation
  ): Effect.Effect<PCResource, PlanningCenterError> {
    return this.core
      .fetch(positionAssignmentsPath(position), {
        method: "POST",
        body: {
          data: {
            type: "PersonTeamPositionAssignment",
            attributes: { person_id: personId },
          },
        },
      })
      .pipe(
        Effect.map((response) => {
          this.invalidatePositionReads();
          return response.data;
        })
      );
  }

  updatePersonPosition(
    assignmentId: string,
    position: PositionLocation,
    { schedulePreference, preferredWeeks }: PositionPreference
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .fetch(`${positionAssignmentsPath(position)}/${assignmentId}`, {
        method: "PATCH",
        body: {
          data: {
            type: "PersonTeamPositionAssignment",
            id: assignmentId,
            attributes: {
              schedule_preference: schedulePreference,
              // Planning Center lists the weeks as text: ["1", "3"].
              preferred_weeks: preferredWeeks.map(String),
            },
          },
        },
      })
      .pipe(
        Effect.asVoid,
        Effect.tap(() =>
          Effect.sync(() => {
            this.invalidatePositionReads();
          })
        )
      );
  }

  /** Requests they already have in the position stay. */
  removePersonPosition(
    assignmentId: string,
    position: PositionLocation
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .request(`${positionAssignmentsPath(position)}/${assignmentId}`, {
        method: "DELETE",
      })
      .pipe(
        Effect.asVoid,
        Effect.tap(() =>
          Effect.sync(() => {
            this.invalidatePositionReads();
          })
        )
      );
  }

  /** A position gained or lost also changes who is on its team. */
  private invalidatePositionReads(): void {
    const scope = this.core.getCacheScope();
    const prefixes = [
      "all-team-people",
      "team-position-assignments",
      "team-assignments",
      "person-team-position-assignments",
    ].map((namespace) => `${scope}:${namespace}`);
    this.caches.collections.deleteWhere((key) =>
      prefixes.some((prefix) => key.startsWith(prefix))
    );
  }

  /**
   * Answers a request as the person it was sent to. Planning Center tells the leader, and a
   * decline may start the team's own search for a replacement.
   */
  answerSchedule(
    scheduleId: string,
    answer: "accept" | "decline",
    reason: string | undefined,
    location: {
      readonly personId: string;
      readonly serviceTypeId: string;
      readonly planId: string;
    }
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .request(
        `/services/v2/people/${location.personId}/schedules/${scheduleId}/${answer}`,
        {
          method: "POST",
          body: {
            data: {
              type: "Schedule",
              attributes: isNonEmptyString(reason) ? { reason } : {},
            },
          },
        }
      )
      .pipe(
        Effect.asVoid,
        Effect.tap(() =>
          Effect.sync(() => {
            this.invalidateScheduleReadCaches(location);
          })
        )
      );
  }

  /**
   * One page of the service types with a signup sheet for the person. Never cached: a spot is
   * gone as soon as anyone takes it.
   */
  getPersonSignupsPage(
    personId: string,
    offset: number
  ): Effect.Effect<PlanningCenterPage, PlanningCenterError> {
    return this.core.fetchPage(
      `/services/v2/people/${personId}/available_signups`,
      {},
      offset
    );
  }

  /** One page of a signup sheet's open spots, with the times each one covers. */
  getPersonSignupSheetsPage(
    personId: string,
    signupId: string,
    offset: number
  ): Effect.Effect<PlanningCenterPage, PlanningCenterError> {
    return this.core.fetchPage(
      `/services/v2/people/${personId}/available_signups/${signupId}/signup_sheets`,
      { include: "signup_sheet_metadata" },
      offset
    );
  }

  /** Takes an open spot: Planning Center adds the person to the plan as confirmed. */
  acceptSignupSheet(
    signupId: string,
    signupSheetId: string,
    location: {
      readonly personId: string;
      readonly serviceTypeId: string;
      readonly planId: string;
    }
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .request(
        `/services/v2/people/${location.personId}/available_signups/${signupId}/signup_sheets/${signupSheetId}/accept`,
        {
          method: "POST",
          body: { data: { type: "SignupSheet", attributes: {} } },
        }
      )
      .pipe(
        Effect.asVoid,
        Effect.tap(() =>
          Effect.sync(() => {
            this.invalidateScheduleReadCaches(location);
          })
        )
      );
  }

  /** Adds a blockout in this organization only, not in the person's linked accounts. */
  createPersonBlockout(
    personId: string,
    blockout: {
      readonly startsAt: string;
      readonly endsAt: string;
      readonly reason: string;
    }
  ): Effect.Effect<PCResource, PlanningCenterError> {
    return this.core
      .fetch(`/services/v2/people/${personId}/blockouts`, {
        method: "POST",
        body: {
          data: {
            type: "Blockout",
            attributes: {
              starts_at: blockout.startsAt,
              ends_at: blockout.endsAt,
              reason: blockout.reason,
              share: false,
            },
          },
        },
      })
      .pipe(
        Effect.map((response) => {
          this.invalidatePersonAvailability(personId);
          return response.data;
        })
      );
  }

  deletePersonBlockout(
    personId: string,
    blockoutId: string
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .request(`/services/v2/people/${personId}/blockouts/${blockoutId}`, {
        method: "DELETE",
      })
      .pipe(
        Effect.asVoid,
        Effect.tap(() =>
          Effect.sync(() => {
            this.invalidatePersonAvailability(personId);
          })
        )
      );
  }

  /** A new blockout also declines unanswered requests, on plans the answer does not name. */
  private invalidatePersonAvailability(personId: string): void {
    const scope = this.core.getCacheScope();
    const person = encodeURIComponent(personId);
    const prefixes = [
      "person-blockouts",
      "person-blockout-dates",
      "person-schedules",
    ].map((namespace) => `${scope}:${namespace}:${person}:`);
    const isStale = (key: string) =>
      prefixes.some((prefix) => key.startsWith(prefix));
    this.caches.pages.deleteWhere(isStale);
    this.caches.collections.deleteWhere(isStale);
    this.caches.collectionPrefixes.deleteWhere(isStale);
    this.invalidatePlanWindowRosters();
  }

  updatePlanPersonStatus(
    planPersonId: string,
    status: "C" | "U" | "D",
    location: PlanPersonLocation
  ): Effect.Effect<PCResource, PlanningCenterError> {
    return this.core
      .fetch(planPersonPath(planPersonId, location), {
        method: "PATCH",
        body: {
          data: {
            type: "PlanPerson",
            id: planPersonId,
            attributes: { status },
          },
        },
      })
      .pipe(
        Effect.map((response) => {
          this.invalidatePlanPersonReads(location);
          return response.data;
        })
      );
  }

  /** Puts them on another position of the same team. Their answer and times stay as they are. */
  movePlanPerson(
    planPersonId: string,
    teamPositionName: string,
    location: PlanPersonLocation
  ): Effect.Effect<PCResource, PlanningCenterError> {
    return this.core
      .fetch(planPersonPath(planPersonId, location), {
        method: "PATCH",
        body: {
          data: {
            type: "PlanPerson",
            id: planPersonId,
            attributes: { team_position_name: teamPositionName },
          },
        },
      })
      .pipe(
        Effect.map((response) => {
          this.invalidatePlanPersonReads(location);
          return response.data;
        })
      );
  }

  updatePlanPersonTimes({
    personId,
    planPersonId,
    serviceTypeId,
    planId,
    planTimeIds,
  }: {
    personId: string;
    planPersonId: string;
    serviceTypeId: string;
    planId: string;
    planTimeIds: string[];
  }): Effect.Effect<PCResource, PlanningCenterError> {
    return this.core
      .fetch(`/services/v2/people/${personId}/plan_people/${planPersonId}`, {
        method: "PATCH",
        body: {
          data: {
            type: "PlanPerson",
            id: planPersonId,
            relationships: {
              times: {
                data: planTimeIds.map((id) => ({ type: "PlanTime", id })),
              },
            },
          },
        },
      })
      .pipe(
        Effect.map((response) => {
          this.invalidateScheduleReadCaches({
            personId,
            serviceTypeId,
            planId,
          });
          return response.data;
        })
      );
  }

  deletePlanPerson(
    planPersonId: string,
    location: PlanPersonLocation
  ): Effect.Effect<void, PlanningCenterError> {
    return this.core
      .request(planPersonPath(planPersonId, location), { method: "DELETE" })
      .pipe(
        Effect.asVoid,
        Effect.tap(() =>
          Effect.sync(() => {
            this.invalidatePlanPersonReads(location);
          })
        )
      );
  }

  private invalidatePlanPersonReads(location: PlanPersonLocation): void {
    if (location.planId !== undefined) {
      this.invalidateScheduleReadCaches(location);
    }
  }

  /**
   * Schedule a person to a plan for a team. Creates a PlanPerson in Planning Center Services.
   */
  createPlanPerson(
    serviceTypeId: string,
    personId: string,
    planId: string,
    teamId: string,
    teamPositionName: string
  ): Effect.Effect<PCResource, PlanningCenterError> {
    return this.core
      .fetch(
        `/services/v2/service_types/${serviceTypeId}/plans/${planId}/team_members`,
        {
          method: "POST",
          body: {
            data: {
              type: "PlanPerson",
              attributes: {
                status: "U",
                person_id: personId,
                team_id: teamId,
                team_position_name: teamPositionName,
              },
            },
          },
        }
      )
      .pipe(
        Effect.map((response) => {
          this.invalidateScheduleReadCaches({
            personId,
            serviceTypeId,
            planId,
          });
          return response.data;
        })
      );
  }

  invalidateScheduleReadCaches({
    personId,
    serviceTypeId,
    planId,
  }: {
    personId?: string;
    serviceTypeId: string;
    planId: string;
  }) {
    const scope = this.core.getCacheScope();
    const personSchedulesPrefix = isNonEmptyString(personId)
      ? [scope, "person-schedules", encodeURIComponent(personId), ""].join(":")
      : null;
    const planTeamMembersKey = this.buildCacheKey(
      "plan-team-members",
      serviceTypeId,
      planId
    );
    const planWindowRosterKey = this.buildCacheKey(
      "plan-window-roster",
      serviceTypeId,
      planId
    );

    this.caches.collections.deleteWhere(
      (key) =>
        (isNonEmptyString(personSchedulesPrefix)
          ? key.startsWith(personSchedulesPrefix)
          : false) || key === planTeamMembersKey
    );
    if (isNonEmptyString(personSchedulesPrefix)) {
      const isPersonSchedules = (key: string) =>
        key.startsWith(personSchedulesPrefix);
      this.caches.collectionPrefixes.deleteWhere(isPersonSchedules);
      this.caches.pages.deleteWhere(isPersonSchedules);
    }
    this.caches.planWindowRosters.deleteWhere(
      (key) => key === planWindowRosterKey
    );
  }

  /** Schedule and plan time writes change rosters, so this account's window copies go. */
  invalidatePlanWindowRosters() {
    const prefix = [this.core.getCacheScope(), "plan-window-roster", ""].join(
      ":"
    );
    this.caches.planWindowRosters.deleteWhere((key) => key.startsWith(prefix));
  }

  invalidatePlanTimeSensitiveReadCaches(planId: string) {
    const scope = this.core.getCacheScope();
    const planTimesPagePrefix = `${this.buildCacheKey("plan-plan-times", planId)}:`;
    const personSchedulesPrefix = [scope, "person-schedules", ""].join(":");
    const isPersonSchedules = (key: string) =>
      key.startsWith(personSchedulesPrefix);

    this.caches.pages.deleteWhere(
      (key) => key.startsWith(planTimesPagePrefix) || isPersonSchedules(key)
    );
    this.caches.collections.deleteWhere(isPersonSchedules);
    this.caches.collectionPrefixes.deleteWhere(isPersonSchedules);
  }

  /**
   * A page is cached as itself, under its offset, so a collection is never cached as complete
   * before its last page is read.
   */
  private cachedPage(
    [namespace, ...parts]: readonly [string, ...string[]],
    ttlMs: number,
    offset: number,
    load: () => Effect.Effect<PlanningCenterPage, PlanningCenterError>
  ): Effect.Effect<PlanningCenterPage, PlanningCenterError> {
    return cachedRead(
      this.caches.pages,
      this.buildCacheKey(namespace, ...parts, String(offset)),
      ttlMs,
      load
    ).pipe(Effect.map((page) => structuredClone(page)));
  }

  private buildCacheKey(namespace: string, ...parts: string[]): string {
    return [
      this.core.getCacheScope(),
      namespace,
      ...parts.map((part) => encodeURIComponent(part)),
    ].join(":");
  }

  private loadAllPeopleFromTeams(): Effect.Effect<
    AllTeamPeopleResponse,
    PlanningCenterError
  > {
    return this.core
      .fetchFirstPages(
        "/services/v2/teams",
        {
          include: "people,team_leaders,service_types",
          ...teamDirectoryFieldsParams,
        },
        TEAM_PAGES_MAX
      )
      .pipe(Effect.map(collectTeamPeople));
  }

  getCacheScope(): string {
    return this.core.getCacheScope();
  }
}
