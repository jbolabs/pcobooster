import {
  addPersonBlockout,
  removePersonBlockout,
} from "@pcobooster/api/application/my-schedule";
import {
  getMyPastYear,
  getPeoplePastPlans,
  getMyScheduledPlans,
  getMySchedule,
  getPeopleBlockedTimes,
  getPeopleBlockouts,
  getPeopleCandidateDetails,
  getPeopleDashboardActivity,
  getPeopleDashboardPerson,
  getPeopleDashboardRoster,
  getPeoplePlanWindowHistory,
  getPeoplePositionCandidates,
  getPeopleSearch,
  getPeopleTeamPositions,
} from "@pcobooster/api/application/people";
import {
  addPosition,
  readPersonPositions,
  removePosition,
  updatePosition,
} from "@pcobooster/api/application/person-positions";
import { ProductApi } from "@pcobooster/contracts/http/api";
import { HttpApiBuilder } from "effect/http-api";

export const PeopleHandlers = HttpApiBuilder.group(
  ProductApi,
  "people",
  (handlers) =>
    handlers
      .handle("positionCandidates", ({ params, query }) =>
        getPeoplePositionCandidates({ ...params, ...query })
      )
      .handle("planWindowHistory", ({ payload }) =>
        getPeoplePlanWindowHistory(payload)
      )
      .handle("candidateDetails", ({ params, payload }) =>
        getPeopleCandidateDetails({ ...params, ...payload })
      )
      .handle("pastPlans", ({ query }) => getPeoplePastPlans(query))
      .handle("blockedTimes", ({ query }) => getPeopleBlockedTimes(query))
      .handle("search", ({ query }) => getPeopleSearch(query))
      .handle("blockouts", ({ params }) => getPeopleBlockouts(params))
      .handle("addBlockout", ({ params, payload }) =>
        addPersonBlockout(params.personId, payload)
      )
      .handle("removeBlockout", ({ params }) =>
        removePersonBlockout(params.personId, params.blockoutId)
      )
      .handle("dashboardRoster", () => getPeopleDashboardRoster())
      .handle("dashboardActivity", ({ query }) =>
        getPeopleDashboardActivity(query)
      )
      .handle("dashboardPerson", ({ params, payload }) =>
        getPeopleDashboardPerson({ ...params, ...payload })
      )
      .handle("teamPositions", ({ params }) => getPeopleTeamPositions(params))
      .handle("positions", ({ params }) => readPersonPositions(params.personId))
      .handle("addPosition", ({ params, payload }) =>
        addPosition(params.personId, payload)
      )
      .handle("updatePosition", ({ params, payload }) =>
        updatePosition(params.personId, params.assignmentId, payload)
      )
      .handle("removePosition", ({ params }) =>
        removePosition(params.personId, params.assignmentId)
      )
      .handle("mySchedule", ({ query }) => getMySchedule(query.offset ?? 0))
      .handle("myPastYear", ({ query }) => getMyPastYear(query.offset ?? 0))
      .handle("myScheduledPlans", () => getMyScheduledPlans())
);
