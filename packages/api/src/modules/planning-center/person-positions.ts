import { isFilledByTags } from "@pcobooster/api/modules/planning-center/get-team-position-people";
import { decodePersonTeamPositionAssignment } from "@pcobooster/api/modules/planning-center/people/resource-schemas";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterCatalogService } from "@pcobooster/api/planning-center/services/catalog-service";
import type {
  PlanningCenterPeopleService,
  PositionLocation,
} from "@pcobooster/api/planning-center/services/people-service";
import { findIncluded } from "@pcobooster/api/planning-center/utils";
import { InvalidInput } from "@pcobooster/contracts/faults/invalid-input";
import { NotFound } from "@pcobooster/contracts/faults/not-found";
import type {
  PersonPosition,
  PositionPreference,
} from "@pcobooster/contracts/http/people-schemas";
import {
  isNonEmptyString,
  isString,
} from "@pcobooster/planning-center-models/json";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect, Option } from "effect";

const relatedId = (
  resource: PCResource | undefined,
  name: string
): string | undefined => {
  const data = resource?.relationships?.[name]?.data;
  return data === undefined || data === null || Array.isArray(data)
    ? undefined
    : data.id;
};

const nameOf = ({ attributes: { name } }: PCResource): string =>
  isString(name) ? name.trim() : "";

/** Null for a position on a team Planning Center has archived or deleted. */
const toPersonPosition = (
  assignment: PCResource,
  included: readonly PCResource[]
): PersonPosition | null => {
  const position = findIncluded(
    included,
    "TeamPosition",
    relatedId(assignment, "team_position")
  );
  const team = findIncluded(included, "Team", relatedId(position, "team"));
  const serviceTypeId = relatedId(team, "service_type");
  if (
    position === undefined ||
    team === undefined ||
    serviceTypeId === undefined ||
    isNonEmptyString(team.attributes.archived_at) ||
    isNonEmptyString(team.attributes.deleted_at)
  ) {
    return null;
  }
  const { schedule_preference: schedulePreference = null, preferred_weeks } =
    Option.getOrUndefined(decodePersonTeamPositionAssignment(assignment))
      ?.attributes ?? {};
  return {
    id: assignment.id,
    positionId: position.id,
    positionName: nameOf(position),
    teamId: team.id,
    teamName: nameOf(team),
    serviceTypeId,
    schedulePreference,
    preferredWeeks:
      schedulePreference === "Choose Weeks" ? (preferred_weeks ?? []) : [],
  };
};

type PositionReads = Pick<
  PlanningCenterPeopleService,
  "getPersonTeamPositionAssignments"
>;

/** The positions someone can be scheduled in, by team, then name. One request. */
export const getPersonPositions = (
  personId: string,
  people: PositionReads
): Effect.Effect<PersonPosition[], PlanningCenterError> =>
  Effect.map(
    people.getPersonTeamPositionAssignments(personId),
    ({ data, included }) =>
      data
        .flatMap((assignment) => toPersonPosition(assignment, included) ?? [])
        .toSorted(
          (a, b) =>
            a.teamName.localeCompare(b.teamName) ||
            a.teamId.localeCompare(b.teamId) ||
            a.positionName.localeCompare(b.positionName)
        )
  );

export const addPersonPosition = (
  personId: string,
  location: PositionLocation,
  people: Pick<PlanningCenterPeopleService, "addPersonPosition">,
  catalog: Pick<
    PlanningCenterCatalogService,
    "getServiceTypeTeamPositionsWithTeams"
  >
): Effect.Effect<{ readonly id: string }, PlanningCenterError | InvalidInput> =>
  Effect.gen(function* addToPosition() {
    const { data } = yield* catalog.getServiceTypeTeamPositionsWithTeams(
      location.serviceTypeId
    );
    const position = data.find(({ id }) => id === location.positionId);
    if (position !== undefined && isFilledByTags(position)) {
      return yield* new InvalidInput({
        message: `${nameOf(position)} is filled by tags in Planning Center. Give them its tag there instead.`,
      });
    }
    const { id } = yield* people.addPersonPosition(personId, location);
    return { id };
  });

/** Finds where the person's place is kept, which also makes sure it is theirs. */
const findPosition = (
  personId: string,
  assignmentId: string,
  people: PositionReads
): Effect.Effect<PersonPosition, PlanningCenterError | NotFound> =>
  Effect.flatMap(getPersonPositions(personId, people), (positions) => {
    const position = positions.find(({ id }) => id === assignmentId);
    return position === undefined
      ? Effect.fail(
          new NotFound({
            message: "They’re no longer in this position. Refresh to see.",
            resource: "position",
          })
        )
      : Effect.succeed(position);
  });

export const updatePersonPosition = (
  personId: string,
  assignmentId: string,
  { schedulePreference, preferredWeeks }: PositionPreference,
  people: PositionReads &
    Pick<PlanningCenterPeopleService, "updatePersonPosition">
): Effect.Effect<void, PlanningCenterError | NotFound | InvalidInput> =>
  Effect.gen(function* updatePosition() {
    const byWeek = schedulePreference === "Choose Weeks";
    if (byWeek && preferredWeeks.length === 0) {
      return yield* new InvalidInput({ message: "Choose at least one week." });
    }
    const position = yield* findPosition(personId, assignmentId, people);
    return yield* people.updatePersonPosition(assignmentId, position, {
      schedulePreference,
      preferredWeeks: byWeek
        ? [...new Set(preferredWeeks)].toSorted((a, b) => a - b)
        : [],
    });
  });

export const removePersonPosition = (
  personId: string,
  assignmentId: string,
  people: PositionReads &
    Pick<PlanningCenterPeopleService, "removePersonPosition">
): Effect.Effect<void, PlanningCenterError | NotFound> =>
  Effect.flatMap(findPosition(personId, assignmentId, people), (position) =>
    people.removePersonPosition(assignmentId, position)
  );
