/** Signup sheets: the open spots Planning Center lets a person put themselves on. */
import { moduleLog } from "@pcobooster/api/logging";
import { relatedId } from "@pcobooster/api/modules/planning-center/get-my-schedule";
import { PlanningCenterApiError } from "@pcobooster/api/planning-center/api-error";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import { isJsonObject } from "@pcobooster/api/planning-center/resource-schemas";
import type { PlanningCenterCatalogService } from "@pcobooster/api/planning-center/services/catalog-service";
import type { PlanningCenterPeopleService } from "@pcobooster/api/planning-center/services/people-service";
import type {
  MySignupsPage,
  OpenSpotsPage,
} from "@pcobooster/contracts/http/my-schedule";
import {
  isNonEmptyString,
  isString,
} from "@pcobooster/planning-center-models/json";
import type { JsonValue } from "@pcobooster/planning-center-models/json";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

const log = moduleLog("planning-center/my-signups");

const FORBIDDEN_STATUS = 403;

const noSignups: MySignupsPage = { signups: [], nextOffset: null };

/**
 * The person's signup sheets in this organization. Planning Center also lists those of the
 * person's linked churches, whose plans this account cannot open.
 */
export const getMySignupsPage = (
  personId: string,
  offset: number,
  services: {
    readonly people: Pick<PlanningCenterPeopleService, "getPersonSignupsPage">;
    readonly catalog: Pick<PlanningCenterCatalogService, "getOrganization">;
  }
): Effect.Effect<MySignupsPage, PlanningCenterError> =>
  Effect.gen(function* readSignups() {
    const page = yield* services.people.getPersonSignupsPage(personId, offset);
    if (page.data.length === 0) {
      return { signups: [], nextOffset: page.nextOffset };
    }
    const organization = yield* services.catalog.getOrganization();
    const signups = page.data.flatMap((signup) => {
      const serviceTypeId = relatedId(signup, "service_type");
      const { service_type_name: name, signups_available: available } =
        signup.attributes;
      return isNonEmptyString(serviceTypeId) &&
        available !== false &&
        relatedId(signup, "organization") === organization.id
        ? [
            {
              id: signup.id,
              serviceTypeId,
              serviceTypeName: isString(name) ? name : "",
            },
          ]
        : [];
    });
    return { signups, nextOffset: page.nextOffset };
  }).pipe(
    // Planning Center refuses this list for some people. They have no spots to take here.
    Effect.catchIf(
      (failure) =>
        failure instanceof PlanningCenterApiError &&
        failure.status === FORBIDDEN_STATUS,
      () =>
        Effect.as(
          log.info("Planning Center refused this person's signup sheets"),
          noSignups
        )
    )
  );

/** Whether a conflicts hash names anything; an empty list in it is no conflict. */
const namesAnything = (value: JsonValue | undefined): boolean => {
  if (Array.isArray(value)) {
    return value.some(namesAnything);
  }
  return isJsonObject(value)
    ? Object.values(value).some(namesAnything)
    : Boolean(value);
};

const serviceTimesOf = (times: readonly PCResource[]): Date[] => {
  const serviceTimes: Date[] = [];
  for (const { attributes } of times) {
    if (
      attributes.time_type !== "service" ||
      !isNonEmptyString(attributes.starts_at)
    ) {
      continue;
    }
    const startsAt = new Date(attributes.starts_at);
    if (!Number.isNaN(startsAt.getTime())) {
      serviceTimes.push(startsAt);
    }
  }
  return serviceTimes.toSorted(
    (left, right) => left.getTime() - right.getTime()
  );
};

export const getOpenSpotsPage = (
  personId: string,
  signupId: string,
  offset: number,
  people: Pick<PlanningCenterPeopleService, "getPersonSignupSheetsPage">
): Effect.Effect<OpenSpotsPage, PlanningCenterError> =>
  Effect.map(
    people.getPersonSignupSheetsPage(personId, signupId, offset),
    (page) => {
      const includedByKey = new Map(
        page.included.map((resource) => [
          `${resource.type}:${resource.id}`,
          resource,
        ])
      );
      const spots = page.data.flatMap((sheet) => {
        const planId = relatedId(sheet, "plan");
        const listed = sheet.relationships?.signup_sheet_metadata?.data;
        const times = (Array.isArray(listed) ? listed : []).flatMap(
          ({ type, id }) => includedByKey.get(`${type}:${id}`) ?? []
        );
        const {
          sort_date: planDate,
          team_name: teamName,
          position_name: positionName,
        } = sheet.attributes;
        const serviceTimes = serviceTimesOf(times);
        const sortDate =
          serviceTimes[0] ?? new Date(isString(planDate) ? planDate : "");
        return isNonEmptyString(planId) && !Number.isNaN(sortDate.getTime())
          ? [
              {
                id: sheet.id,
                planId,
                sortDate,
                serviceTimes,
                assignment: [teamName, positionName]
                  .filter(isNonEmptyString)
                  .join(" · "),
                hasConflict: times.some(({ attributes }) =>
                  namesAnything(attributes.conflicts)
                ),
              },
            ]
          : [];
      });
      return { spots, nextOffset: page.nextOffset };
    }
  );
