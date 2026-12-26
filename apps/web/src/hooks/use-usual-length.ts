import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import {
  plansForUsualLength,
  USUAL_LENGTH_DAYS,
  usualLength,
} from "@pcobooster/planning-center-models/usual-length";
import { useQueries, useQuery } from "@tanstack/react-query";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { planWindowQueryOptions } from "@/hooks/use-recent-sets";
import { currentDate } from "@/lib/clock";

/** A run sheet hardly changes once its service is over. */
export const PAST_ITEMS_STALE_TIME_MS = 60 * 60 * 1000;

/**
 * The run sheets of the last few plans at this service type, for what LIVE recorded in them.
 * Null until all of them are read, so a number made from them doesn't move while it is read.
 */
export const usePastRunSheets = (
  serviceTypeId: string | null,
  isWanted: boolean
): readonly (readonly PlanItem[])[] | null => {
  const timeZone = useOrganizationTimeZone();
  const todayKey = formatCalendarDayInTimeZone(currentDate(), timeZone);
  const plans = useQuery({
    ...planWindowQueryOptions(serviceTypeId ?? "", {
      startDay: addCalendarDaysToDayKey(todayKey, -USUAL_LENGTH_DAYS),
      days: "30",
    }),
    enabled: serviceTypeId !== null && isWanted,
  });
  const past = isWanted
    ? plansForUsualLength(plans.data ?? [], todayKey, timeZone)
    : [];
  return useQueries({
    queries: past.map((plan) => ({
      ...createPlanItemsQueryOptions(serviceTypeId, plan.id),
      staleTime: PAST_ITEMS_STALE_TIME_MS,
    })),
    combine: (results) =>
      results.every(({ isSuccess }) => isSuccess)
        ? results.map(({ data }) => data ?? [])
        : null,
  });
};

/**
 * How long an item has been running at this service type lately. Null until that is known, when
 * LIVE never recorded it, and once the item itself has been recorded.
 */
export const useUsualLength = (
  item: PlanItem,
  serviceTypeId: string | null
): number | null => {
  const isRecorded = (item.liveLengths ?? []).length > 0;
  const past = usePastRunSheets(serviceTypeId, !isRecorded);
  return isRecorded || past === null ? null : usualLength(item, past);
};
