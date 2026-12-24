import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterPeopleService } from "@pcobooster/api/planning-center/services/people-service";
import type { MySchedulePage } from "@pcobooster/contracts/http/people-schemas";
import { zonedWallTimeToUtcIso } from "@pcobooster/planning-center-models/calendar";
import {
  isNonEmptyString,
  isString,
} from "@pcobooster/planning-center-models/json";
import type { JsonValue } from "@pcobooster/planning-center-models/json";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

const relatedId = (resource: PCResource, name: string): string | null => {
  const data = resource.relationships?.[name]?.data;
  return data && !Array.isArray(data) ? data.id : null;
};

const isConfirmed = (status: JsonValue | undefined): boolean =>
  isString(status) && ["c", "confirmed"].includes(status.trim().toLowerCase());

/** The sideloaded service times a schedule lists; its rehearsals are not sideloaded. */
const serviceTimesOf = (
  schedule: PCResource,
  startsAtById: ReadonlyMap<string, Date>
): Date[] => {
  const data = schedule.relationships?.times?.data;
  const listed = Array.isArray(data) ? data : [];
  return listed
    .flatMap(({ id }) => {
      const startsAt = startsAtById.get(id);
      return startsAt === undefined ? [] : [startsAt];
    })
    .toSorted((left, right) => left.getTime() - right.getTime());
};

const indexServiceTimes = (
  included: readonly PCResource[]
): Map<string, Date> => {
  const startsAtById = new Map<string, Date>();
  for (const { type, id, attributes } of included) {
    if (
      type !== "PlanTime" ||
      attributes.time_type !== "service" ||
      !isNonEmptyString(attributes.starts_at)
    ) {
      continue;
    }
    const startsAt = new Date(attributes.starts_at);
    if (!Number.isNaN(startsAt.getTime())) {
      startsAtById.set(id, startsAt);
    }
  }
  return startsAtById;
};

/**
 * Planning Center writes `sort_date` as the organization's wall time labelled UTC: a 10 AM
 * Pacific service reads `10:00:00Z`.
 */
const sortDateInstant = (
  sortDate: string,
  orgTimeZone: string
): Date | null => {
  const wallTime = new Date(sortDate);
  if (Number.isNaN(wallTime.getTime())) {
    return null;
  }
  const iso = wallTime.toISOString();
  return new Date(
    zonedWallTimeToUtcIso(iso.slice(0, 10), iso.slice(11, 16), orgTimeZone)
  );
};

export const getMySchedulePage = (
  personId: string,
  offset: number,
  after: string,
  orgTimeZone: string,
  people: Pick<PlanningCenterPeopleService, "getPersonUpcomingSchedulesPage">
): Effect.Effect<MySchedulePage, PlanningCenterError> =>
  Effect.gen(function* readSchedulePage() {
    const page = yield* people.getPersonUpcomingSchedulesPage(
      personId,
      after,
      offset
    );
    const startsAtById = indexServiceTimes(page.included);
    const entries: MySchedulePage["entries"] = [];
    for (const schedule of page.data) {
      const planId = relatedId(schedule, "plan");
      const serviceTypeId = relatedId(schedule, "service_type");
      const attrs = schedule.attributes;
      if (
        !isNonEmptyString(planId) ||
        !isNonEmptyString(serviceTypeId) ||
        attrs.plan_visible_to_me === false ||
        !isNonEmptyString(attrs.sort_date)
      ) {
        continue;
      }
      const serviceTimes = serviceTimesOf(schedule, startsAtById);
      // The person's own first service: a plan may start on a day they are not on.
      const sortDate =
        serviceTimes[0] ?? sortDateInstant(attrs.sort_date, orgTimeZone);
      if (sortDate === null) {
        continue;
      }
      entries.push({
        id: schedule.id,
        status: isConfirmed(attrs.status) ? "confirmed" : "pending",
        canAnswerByTime: attrs.can_accept_partial === true,
        serviceTimes,
        planId,
        serviceTypeId,
        sortDate,
        serviceTypeName: isString(attrs.service_type_name)
          ? attrs.service_type_name
          : "",
        assignment: [attrs.team_name, attrs.team_position_name]
          .filter(isNonEmptyString)
          .join(" · "),
      });
    }
    return { entries, nextOffset: page.nextOffset };
  });
