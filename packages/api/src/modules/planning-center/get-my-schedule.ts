import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterPeopleService } from "@pcobooster/api/planning-center/services/people-service";
import type {
  MyPastYearPage,
  MySchedulePage,
  PastPlan,
} from "@pcobooster/contracts/http/people-schemas";
import {
  isNonEmptyString,
  isString,
} from "@pcobooster/planning-center-models/json";
import type { JsonValue } from "@pcobooster/planning-center-models/json";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

export const relatedId = (
  resource: PCResource,
  name: string
): string | null => {
  const data = resource.relationships?.[name]?.data;
  return data && !Array.isArray(data) ? data.id : null;
};

const isConfirmed = (status: JsonValue | undefined): boolean =>
  isString(status) && ["c", "confirmed"].includes(status.trim().toLowerCase());

const listedTimeIds = (schedule: PCResource): string[] => {
  const data = schedule.relationships?.times?.data;
  return Array.isArray(data) ? data.map(({ id }) => id) : [];
};

/** What a schedule's listed times are: Planning Center sideloads only the service times. */
const timesOf = (
  schedule: PCResource,
  startsAtById: ReadonlyMap<string, Date>
): Pick<MySchedulePage["entries"][number], "serviceTimes" | "otherTimeIds"> => {
  const serviceTimes: Date[] = [];
  const otherTimeIds: string[] = [];
  for (const id of listedTimeIds(schedule)) {
    const startsAt = startsAtById.get(id);
    if (startsAt === undefined) {
      otherTimeIds.push(id);
    } else {
      serviceTimes.push(startsAt);
    }
  }
  return {
    serviceTimes: serviceTimes.toSorted(
      (left, right) => left.getTime() - right.getTime()
    ),
    otherTimeIds,
  };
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

export const getMySchedulePage = (
  personId: string,
  offset: number,
  after: string,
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
      const { serviceTimes, otherTimeIds } = timesOf(schedule, startsAtById);
      // The person's own first service: a plan may start on a day they are not on.
      const sortDate = serviceTimes[0] ?? new Date(attrs.sort_date);
      if (Number.isNaN(sortDate.getTime())) {
        continue;
      }
      entries.push({
        id: schedule.id,
        status: isConfirmed(attrs.status) ? "confirmed" : "pending",
        canAnswerByTime: attrs.can_accept_partial === true,
        serviceTimes,
        otherTimeIds,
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

/** The plan, team and position of each schedule; one without a plan says nothing. */
export const toPastPlans = (schedules: readonly PCResource[]): PastPlan[] =>
  schedules.flatMap((schedule) => {
    const planId = relatedId(schedule, "plan");
    const {
      status,
      team_name: teamName,
      team_position_name: positionName,
    } = schedule.attributes;
    return isNonEmptyString(planId)
      ? [
          {
            planId,
            teamName: isString(teamName) ? teamName : "",
            positionName: isString(positionName) ? positionName : "",
            status: isConfirmed(status) ? "confirmed" : "pending",
          },
        ]
      : [];
  });

/** One page of the plans the person was or is on since `after`, without ones they declined. */
export const getMyPastYearPage = (
  personId: string,
  offset: number,
  after: string,
  people: Pick<PlanningCenterPeopleService, "getPersonPlansPage">
): Effect.Effect<MyPastYearPage, PlanningCenterError> =>
  Effect.gen(function* readPastYearPage() {
    const page = yield* people.getPersonPlansPage(personId, after, offset);
    return { entries: toPastPlans(page.data), nextOffset: page.nextOffset };
  });
