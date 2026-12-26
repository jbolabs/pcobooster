import type {
  PeopleDashboardMonth,
  PeopleDashboardMonthDay,
} from "@pcobooster/contracts/http/people-schemas";
import {
  formatCalendarDayInTimeZone,
  zonedWallTimeToUtcIso,
} from "@pcobooster/planning-center-models/calendar";
import {
  monthKeyOf,
  shiftMonth,
} from "@pcobooster/planning-center-models/my-schedule";
import type {
  DaySpan,
  MyScheduleStatus,
} from "@pcobooster/planning-center-models/my-schedule";
import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

import { isConfirmedStatus } from "@/components/people/calendar";
import { parsePlanRoute } from "@/lib/app-routes";

/** Planning Center’s plans rarely reach further, and a mistyped year must not read for ever. */
const MAX_MONTHS = 12;

/** The months a span touches, soonest first. */
export const monthsOfSpan = ({ startDay, endDay }: DaySpan): string[] => {
  const last = monthKeyOf(endDay);
  const months: string[] = [];
  let month = monthKeyOf(startDay);
  while (month <= last && months.length < MAX_MONTHS) {
    months.push(month);
    month = shiftMonth(month, 1);
  }
  return months;
};

/** A spot someone leaves empty by being away. */
export interface LeftSpot {
  readonly position: TeamPosition;
  /** Their place in it, or null once they declined and are off it. */
  readonly planPersonId: string | null;
}

/** The spots on one plan that someone holds, or declined with nobody in their place yet. */
export const spotsOf = (
  groups: readonly TeamPositionGroup[],
  personId: string
): LeftSpot[] =>
  groups.flatMap(({ positions }) =>
    positions.flatMap((position): LeftSpot[] => {
      const held = (position.filledPeople ?? []).filter(
        (person) => person.personId === personId
      );
      if (held.length > 0) {
        return held.map(({ planPersonId }) => ({ position, planPersonId }));
      }
      return (position.declinedPeople ?? []).some(
        (person) => person.personId === personId
      )
        ? [{ position, planPersonId: null }]
        : [];
    })
  );

/** One service someone is on, as far as blocking its day goes. */
export interface PersonService {
  readonly id: string;
  readonly planId: string;
  /** Null when Planning Center didn’t say, so its plan can’t be opened. */
  readonly serviceTypeId: string | null;
  readonly serviceTypeName: string;
  readonly status: MyScheduleStatus;
  readonly sortDate: Date;
  readonly serviceTimes: readonly Date[];
}

/** The services someone is on in a month they haven’t declined, each at noon on its day. */
export const servicesInMonth = (
  month: PeopleDashboardMonth,
  monthDays: readonly PeopleDashboardMonthDay[],
  orgTimeZone: string
): PersonService[] => {
  const monthKey = `${month.year}-${String(month.monthIndex + 1).padStart(2, "0")}`;
  return monthDays.flatMap((entry, index) => {
    if (entry.kind !== "service") {
      return [];
    }
    const id = `${monthKey}:${index}`;
    const plan =
      entry.planUrl === undefined ? null : parsePlanRoute(entry.planUrl);
    return [
      {
        id,
        planId: plan?.planId ?? id,
        serviceTypeId: plan?.serviceTypeId ?? null,
        serviceTypeName: entry.serviceTypeName ?? "Service",
        status: isConfirmedStatus(entry.status) ? "confirmed" : "pending",
        sortDate: new Date(
          zonedWallTimeToUtcIso(
            `${monthKey}-${String(entry.day).padStart(2, "0")}`,
            "12:00",
            orgTimeZone
          )
        ),
        serviceTimes: [],
      },
    ];
  });
};

/** The other service types someone serves in, by org day. */
export const servingElsewhere = (
  services: readonly PersonService[],
  serviceTypeId: string,
  orgTimeZone: string
): ReadonlyMap<string, readonly string[]> => {
  const byDay = new Map<string, string[]>();
  for (const service of services) {
    if (
      service.serviceTypeId === null ||
      service.serviceTypeId === serviceTypeId
    ) {
      continue;
    }
    const day = formatCalendarDayInTimeZone(service.sortDate, orgTimeZone);
    const names = byDay.get(day) ?? [];
    if (!names.includes(service.serviceTypeName)) {
      byDay.set(day, [...names, service.serviceTypeName]);
    }
  }
  return byDay;
};
