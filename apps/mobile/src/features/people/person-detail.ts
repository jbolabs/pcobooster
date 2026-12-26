/**
 * One person's month and rotation: the rules behind the person screen (Swift
 * `PersonDetailModel` and the web's `detail-body.tsx`). Blockouts are read by
 * `@pcobooster/planning-center-models/blockouts`, which the web shares.
 */
import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import { Option, Schema } from "effect";

import type { PlanIds } from "../plan/reads";
import {
  assembleDashboard,
  monthKey,
  SEPARATOR,
  todayInMonth,
} from "./dashboard";
import type { PeopleDashboard } from "./dashboard";
import type {
  Activity,
  DashboardMonth,
  MonthDay,
  PersonDetail,
  Roster,
} from "./types";

const decodeMonthParam = Schema.decodeUnknownOption(
  Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}$/u))
);

/** A `YYYY-MM` month from a route, or null for the current month. */
export const parseMonthParam = (
  value: string | readonly string[] | undefined
): string | null => Option.getOrNull(decodeMonthParam(value));

const shiftMonthKey = (
  year: number,
  monthIndex: number,
  delta: number
): string => {
  // A civil-month carrier at UTC noon, so it is read in UTC.
  const date = new Date(Date.UTC(year, monthIndex + delta, 1, 12));
  return formatCalendarDayInTimeZone(date, "UTC").slice(0, 7);
};

/**
 * The dashboard over everyone whose activity the cache already holds, for the person screen's
 * first frame (the web's `readPeopleDashboardFromQueryCache`).
 */
export const cachedDashboard = (
  roster: Roster | undefined,
  activities: readonly Activity[]
): PeopleDashboard | undefined =>
  roster === undefined
    ? undefined
    : assembleDashboard(roster, activities, {
        scopePersonIds: roster.people.map((person) => person.id),
        sampleCount: roster.people.length,
        loadingPersonIds: new Set(),
      });

/**
 * A person detail built from the dashboard's own activity for them when it covers `month`, so
 * opening someone the list knows never flashes a skeleton (the web's
 * `getCachedPeopleDashboardPersonDetail`). It claims no unresolved rehearsal times and no
 * continuation; the real answer replaces it.
 */
export const placeholderDetail = (
  dashboard: PeopleDashboard | undefined,
  personId: string,
  month: string | null
): PersonDetail | undefined => {
  if (dashboard === undefined) {
    return undefined;
  }
  if (month !== null && month !== monthKey(dashboard.month)) {
    return undefined;
  }
  const person = dashboard.members.find((member) => member.id === personId);
  if (person === undefined) {
    return undefined;
  }
  return {
    generatedAt: "",
    month: dashboard.month,
    previousMonth: shiftMonthKey(
      dashboard.month.year,
      dashboard.month.monthIndex,
      -1
    ),
    nextMonth: shiftMonthKey(
      dashboard.month.year,
      dashboard.month.monthIndex,
      1
    ),
    person,
    requestBudget: {
      limit: 0,
      planningCenterRequests: 0,
      unresolvedRehearsalTimes: 0,
    },
    continuation: null,
  };
};

/** "Band, Vocals · Keys, Acoustic Guitar": their teams, then their most common positions. */
export const describePerson = (
  teams: readonly string[],
  roles: readonly string[]
): string =>
  [teams.join(", "), roles.join(", ")]
    .filter((part) => part !== "")
    .join(SEPARATOR);

const PLAN_URL =
  /^\/services\/(?<serviceTypeId>[^/]+)\/plans\/(?<planId>[^/]+)(?:\/|$)/u;

/** The plan a commitment belongs to (`planUrl` is `/services/<st>/plans/<plan>/lineup`). */
export const commitmentPlan = (
  entry: Pick<MonthDay, "planUrl">
): PlanIds | null => {
  const groups =
    entry.planUrl === undefined
      ? undefined
      : PLAN_URL.exec(entry.planUrl)?.groups;
  const serviceTypeId = groups?.serviceTypeId;
  const planId = groups?.planId;
  return serviceTypeId === undefined || planId === undefined
    ? null
    : {
        serviceTypeId: decodeURIComponent(serviceTypeId),
        planId: decodeURIComponent(planId),
      };
};

/** The month's commitments, split around today when the month is the current one. */
export const commitmentGroups = (
  entries: readonly MonthDay[],
  month: DashboardMonth,
  todayKey: string
): {
  readonly title: string | null;
  readonly isPast: boolean;
  readonly entries: readonly MonthDay[];
}[] => {
  const sorted = entries.toSorted((a, b) => a.day - b.day);
  const key = monthKey(month);
  const today = todayInMonth(todayKey, month);
  if (today === null) {
    return sorted.length === 0
      ? []
      : [{ title: null, isPast: key < todayKey.slice(0, 7), entries: sorted }];
  }
  const upcoming = sorted.filter((entry) => entry.day >= today);
  const earlier = sorted.filter((entry) => entry.day < today);
  return [
    ...(upcoming.length === 0
      ? []
      : [{ title: "Coming up", isPast: false, entries: upcoming }]),
    ...(earlier.length === 0
      ? []
      : [{ title: "Earlier this month", isPast: true, entries: earlier }]),
  ];
};

/** "4 services · 1 rehearsal", or nothing scheduled. */
export const describeMonth = (entries: readonly MonthDay[]): string => {
  const serviceDays = new Set<number>();
  const rehearsalDays = new Set<number>();
  for (const entry of entries) {
    (entry.kind === "service" ? serviceDays : rehearsalDays).add(entry.day);
  }
  const services = serviceDays.size;
  const rehearsals = rehearsalDays.size;
  if (services === 0 && rehearsals === 0) {
    return "Nothing scheduled";
  }
  const parts: string[] = [];
  if (services > 0) {
    parts.push(`${services} ${services === 1 ? "service" : "services"}`);
  }
  if (rehearsals > 0) {
    parts.push(
      `${rehearsals} ${rehearsals === 1 ? "rehearsal" : "rehearsals"}`
    );
  }
  return parts.join(SEPARATOR);
};

/** "Sun 4" for a day of the dashboard month (a civil date, read in UTC). */
export const formatMonthDay = (month: DashboardMonth, day: number): string =>
  formatCalendarDateLabel(
    new Date(Date.UTC(month.year, month.monthIndex, day, 12)),
    "UTC",
    "weekdayMonthDay"
  );

/** Planning Center's status codes as words. */
export const statusLabel = (status: string | undefined): string => {
  switch ((status ?? "").trim().toUpperCase()) {
    case "C":
    case "CONFIRMED": {
      return "Confirmed";
    }
    case "D":
    case "DECLINED": {
      return "Declined";
    }
    default: {
      return "Pending";
    }
  }
};

/** "Keys · Rehearsal · Sunday Gathering", for a row that shows the answer itself. */
export const describeAssignment = (entry: MonthDay): string =>
  [
    entry.positionName ?? "Scheduled",
    entry.kind === "rehearsal" ? "Rehearsal" : null,
    entry.serviceTypeName === undefined || entry.serviceTypeName === ""
      ? null
      : entry.serviceTypeName,
  ]
    .filter((part) => part !== null)
    .join(SEPARATOR);

/** "Keys · Sunday Gathering · Confirmed"; a rehearsal leaves its answer out. */
export const describeCommitment = (entry: MonthDay): string =>
  entry.kind === "rehearsal"
    ? describeAssignment(entry)
    : [describeAssignment(entry), statusLabel(entry.status)].join(SEPARATOR);

export interface CommitmentLines {
  readonly title: string;
  readonly detail: string;
}

/** A day in someone's month: the service or "Rehearsal", then what they do there. */
export const commitmentLines = (
  entry: MonthDay,
  isBlocked: boolean
): CommitmentLines => {
  const service = entry.serviceTypeName ?? "";
  const position = entry.positionName ?? "";
  const serviceTitle = service === "" ? "Scheduled" : service;
  return {
    title: entry.kind === "rehearsal" ? "Rehearsal" : serviceTitle,
    detail: [position, isBlocked ? "Blocked out" : ""]
      .filter((part) => part !== "")
      .join(SEPARATOR),
  };
};

/** The plan of their next service when the month on screen holds it. */
export const nextServingPlan = (
  nextServingOn: string | null,
  month: DashboardMonth,
  monthDays: readonly MonthDay[]
): PlanIds | null => {
  if (
    nextServingOn === null ||
    !nextServingOn.startsWith(`${monthKey(month)}-`)
  ) {
    return null;
  }
  const day = Number(nextServingOn.slice(8));
  const entry = monthDays.find(
    (candidate) => candidate.day === day && candidate.kind === "service"
  );
  return entry === undefined ? null : commitmentPlan(entry);
};
