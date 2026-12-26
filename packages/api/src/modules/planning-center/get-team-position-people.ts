import { decodePersonTeamPositionAssignment } from "@pcobooster/api/modules/planning-center/people/resource-schemas";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterPeopleService } from "@pcobooster/api/planning-center/services/people-service";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  isNonEmptyString,
  isNumber,
  isString,
} from "@pcobooster/planning-center-models/json";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect, Option } from "effect";

export interface TeamPositionPerson {
  personId: string;
  /** The org `YYYY-MM-DD` they were given the position. */
  assignedOn: string | null;
  /** How often they asked to serve in it, such as "Every other week". */
  schedulePreference: string | null;
  /** Weeks of the month (1 to 5) they chose, when they chose weeks. */
  preferredWeeks: number[];
}

export interface TeamPositions {
  positions: {
    id: string;
    name: string;
    filledByTags: boolean;
    people: TeamPositionPerson[];
  }[];
}

export interface TeamPositionPeopleDependencies {
  readonly peopleService: Pick<
    PlanningCenterPeopleService,
    "getTeamPositionAssignments" | "getTeamPositions"
  >;
  readonly resolveTimeZone: Effect.Effect<string, PlanningCenterError>;
}

/** The attributes that make Planning Center fill a position from tags instead of by name. */
const TAG_ATTRIBUTES = ["tags", "tag_groups", "negative_tag_groups"] as const;

export const isFilledByTags = (position: PCResource) =>
  TAG_ATTRIBUTES.some((attribute) => {
    const value = position.attributes[attribute];
    return Array.isArray(value) && value.length > 0;
  });

const relatedId = (resource: PCResource, name: string) => {
  const data = resource.relationships?.[name]?.data;
  return data === undefined || data === null || Array.isArray(data)
    ? undefined
    : data.id;
};

const sequenceOf = ({ attributes: { sequence } }: PCResource) =>
  isNumber(sequence) ? sequence : Number.MAX_SAFE_INTEGER;

const schedulePreferenceOf = (assignment: PCResource) => {
  const { schedule_preference: schedulePreference = null, preferred_weeks } =
    Option.getOrUndefined(decodePersonTeamPositionAssignment(assignment))
      ?.attributes ?? {};
  return {
    schedulePreference,
    preferredWeeks:
      schedulePreference === "Choose Weeks" ? (preferred_weeks ?? []) : [],
  };
};

/**
 * Every position on a team with the people assigned to it, nobody included. Two Planning Center
 * requests cold for a team with up to a hundred positions and a hundred assignments.
 */
export const getTeamPositionPeople = (
  teamId: string,
  { peopleService, resolveTimeZone }: TeamPositionPeopleDependencies
): Effect.Effect<TeamPositions, PlanningCenterError> =>
  Effect.gen(function* readTeamPositionPeople() {
    const [orgTimeZone, positions, assignments] = yield* Effect.all(
      [
        resolveTimeZone,
        peopleService.getTeamPositions(teamId),
        peopleService.getTeamPositionAssignments(teamId),
      ],
      { concurrency: "unbounded" }
    );
    const peopleByPosition = new Map<string, TeamPositionPerson[]>();
    for (const assignment of assignments.data) {
      const positionId = relatedId(assignment, "team_position");
      const personId = relatedId(assignment, "person");
      if (positionId === undefined || personId === undefined) {
        continue;
      }
      const { created_at: createdAt } = assignment.attributes;
      const people = peopleByPosition.get(positionId) ?? [];
      people.push({
        personId,
        assignedOn: isNonEmptyString(createdAt)
          ? formatCalendarDayInTimeZone(new Date(createdAt), orgTimeZone)
          : null,
        ...schedulePreferenceOf(assignment),
      });
      peopleByPosition.set(positionId, people);
    }
    return {
      positions: positions.data
        .toSorted((a, b) => sequenceOf(a) - sequenceOf(b))
        .map((position) => ({
          id: position.id,
          name: isString(position.attributes.name)
            ? position.attributes.name.trim()
            : "",
          filledByTags: isFilledByTags(position),
          people: peopleByPosition.get(position.id) ?? [],
        })),
    };
  });
