import { toBlockout } from "@pcobooster/api/modules/planning-center/people/transforms";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterPeopleService } from "@pcobooster/api/planning-center/services/people-service";
import type {
  MyBlockout,
  MyBlockoutDate,
  MyBlockoutDatesPage,
  BlockDaysInput,
  MyBlockoutsPage,
} from "@pcobooster/contracts/http/my-schedule";
import {
  formatCalendarDayInTimeZone,
  formatWallTimeInTimeZone,
  zonedWallTimeToUtcIso,
} from "@pcobooster/planning-center-models/calendar";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

const LAST_MINUTE = "23:59";
const LAST_SECONDS_MS = 59_000;

/** A blockout's days in its own zone. One that ends at midnight ends on the day before. */
const toDates = (
  resource: PCResource,
  parent: PCResource,
  orgTimeZone: string
): MyBlockoutDate | null => {
  const blockout = toBlockout(resource, parent);
  if (blockout === null) {
    return null;
  }
  const { id, startsAt, endsAt } = blockout;
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    return null;
  }
  const timeZone = isNonEmptyString(blockout.timeZone)
    ? blockout.timeZone
    : orgTimeZone;
  const lastInstant =
    endsAt > startsAt ? new Date(endsAt.getTime() - 1) : endsAt;
  const start = formatWallTimeInTimeZone(startsAt, timeZone);
  const end = formatWallTimeInTimeZone(lastInstant, timeZone);
  return {
    id,
    startDay: start.dateKey,
    endDay: end.dateKey,
    startsAt,
    endsAt,
    timeZone,
    allDay: start.timeValue === "00:00" && end.timeValue === LAST_MINUTE,
  };
};

const isRepeating = ({ attributes }: PCResource): boolean =>
  isNonEmptyString(attributes.repeat_frequency) &&
  attributes.repeat_frequency !== "no_repeat";

const toMyBlockout = (
  resource: PCResource,
  orgTimeZone: string
): MyBlockout | null => {
  const dates = toDates(resource, resource, orgTimeZone);
  if (dates === null) {
    return null;
  }
  const { reason } = resource.attributes;
  return {
    ...dates,
    reason: isNonEmptyString(reason) ? reason : "",
    repeats: isRepeating(resource),
  };
};

/** Whether a blockout, or any repeat of it, can still be ahead on `todayKey`. */
const isAhead = (
  resource: PCResource,
  blockout: MyBlockout,
  todayKey: string
): boolean => {
  if (blockout.endDay >= todayKey) {
    return true;
  }
  const { repeat_until: repeatUntil } = resource.attributes;
  return (
    blockout.repeats &&
    (!isNonEmptyString(repeatUntil) || repeatUntil.slice(0, 10) >= todayKey)
  );
};

interface PageInput {
  readonly personId: string;
  readonly offset: number;
  readonly orgTimeZone: string;
  readonly now: Date;
}

export const getMyBlockoutsPage = (
  { personId, offset, orgTimeZone, now }: PageInput,
  people: Pick<PlanningCenterPeopleService, "getPersonBlockoutsPage">
): Effect.Effect<MyBlockoutsPage, PlanningCenterError> =>
  Effect.map(people.getPersonBlockoutsPage(personId, offset), (page) => {
    const todayKey = formatCalendarDayInTimeZone(now, orgTimeZone);
    return {
      blockouts: page.data.flatMap((resource) => {
        const blockout = toMyBlockout(resource, orgTimeZone);
        return blockout !== null && isAhead(resource, blockout, todayKey)
          ? [blockout]
          : [];
      }),
      nextOffset: page.nextOffset,
    };
  });

export const getMyBlockoutDatesPage = (
  {
    personId,
    blockoutId,
    offset,
    orgTimeZone,
    now,
  }: PageInput & { readonly blockoutId: string },
  people: Pick<PlanningCenterPeopleService, "getPersonBlockoutDatesPage">
): Effect.Effect<MyBlockoutDatesPage, PlanningCenterError> =>
  Effect.map(
    people.getPersonBlockoutDatesPage(personId, blockoutId, offset),
    (page) => {
      const todayKey = formatCalendarDayInTimeZone(now, orgTimeZone);
      return {
        dates: page.data.flatMap((resource) => {
          const dates = toDates(resource, resource, orgTimeZone);
          return dates !== null && dates.endDay >= todayKey ? [dates] : [];
        }),
        nextOffset: page.nextOffset,
      };
    }
  );

/** Blocks whole days: midnight on the first to 23:59:59 on the last, in the organization's zone. */
export const addWholeDayBlockout = (
  personId: string,
  { startDay, endDay, reason }: BlockDaysInput,
  orgTimeZone: string,
  people: Pick<PlanningCenterPeopleService, "createPersonBlockout">
): Effect.Effect<MyBlockout, PlanningCenterError> => {
  const startsAt = new Date(
    zonedWallTimeToUtcIso(startDay, "00:00", orgTimeZone)
  );
  const endsAt = new Date(
    Date.parse(zonedWallTimeToUtcIso(endDay, LAST_MINUTE, orgTimeZone)) +
      LAST_SECONDS_MS
  );
  return Effect.map(
    people.createPersonBlockout(personId, {
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      reason: reason ?? "",
    }),
    ({ id }) => ({
      id,
      startDay,
      endDay,
      startsAt,
      endsAt,
      timeZone: orgTimeZone,
      allDay: true,
      reason: reason ?? "",
      repeats: false,
    })
  );
};
