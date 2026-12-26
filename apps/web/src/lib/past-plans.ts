import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { matchesSearchText } from "@pcobooster/planning-center-models/search-text";
import {
  buildServicePlanRows,
  formatPlanDate,
} from "@pcobooster/planning-center-models/service-plans";
import type {
  ServicePlanRow,
  ServicePlanRowPlan,
  ServicePlanRowServiceType,
} from "@pcobooster/planning-center-models/service-plans";

/** One service type's plans, latest first, as far back as they have been read. */
export interface ReadHistory {
  serviceType: ServicePlanRowServiceType;
  plans: readonly ServicePlanRowPlan[];
  /** False once its first plan has been read. */
  hasMore: boolean;
}

export interface PastPlans {
  rows: ServicePlanRow[];
  /** The day the rows are complete back to; null once everything has been read. */
  since: string | null;
}

export const matchesPlanSearch = (
  row: ServicePlanRow,
  search: string,
  orgTimeZone: string
): boolean =>
  matchesSearchText(
    search,
    row.serviceTypeName,
    row.planTitle,
    row.seriesTitle ?? "",
    formatPlanDate(row.sortDate, orgTimeZone)
  );

/**
 * Plans before `beforeDay`, latest first. A page of a weekly service covers less time than a page of a
 * monthly one, so plans older than what every service type has reached wait for the next page
 * instead of appearing between rows already on screen.
 */
export const listPastPlans = (
  histories: readonly ReadHistory[],
  beforeDay: string,
  orgTimeZone: string
): PastPlans => {
  const rows = buildServicePlanRows(
    histories.map(({ serviceType }) => serviceType),
    (_serviceType, index) => histories[index]?.plans,
    new Set(histories.map(({ serviceType }) => serviceType.id))
  )
    .toReversed()
    .map((row) => ({
      row,
      day: formatCalendarDayInTimeZone(row.sortDate, orgTimeZone),
    }));
  let since: string | null = null;
  for (const { serviceType, hasMore } of histories) {
    const oldest = hasMore
      ? rows.findLast(({ row }) => row.serviceTypeId === serviceType.id)?.day
      : undefined;
    if (oldest !== undefined && (since === null || oldest > since)) {
      since = oldest;
    }
  }
  return {
    rows: rows.flatMap(({ row, day }) =>
      day < beforeDay && (since === null || day >= since) ? [row] : []
    ),
    since,
  };
};
