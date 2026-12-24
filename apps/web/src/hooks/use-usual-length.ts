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

const PAST_ITEMS_STALE_TIME_MS = 60 * 60 * 1000;

/**
 * How long an item has been running at this service type lately. Null until the last few plans
 * are read, when LIVE never recorded it, and once the item itself has been recorded.
 */
export const useUsualLength = (
  item: PlanItem,
  serviceTypeId: string | null
): number | null => {
  const timeZone = useOrganizationTimeZone();
  const todayKey = formatCalendarDayInTimeZone(currentDate(), timeZone);
  const isRecorded = (item.liveLengths ?? []).length > 0;
  const plans = useQuery({
    ...planWindowQueryOptions(serviceTypeId ?? "", {
      startDay: addCalendarDaysToDayKey(todayKey, -USUAL_LENGTH_DAYS),
      days: "30",
    }),
    enabled: serviceTypeId !== null && !isRecorded,
  });
  const past = isRecorded
    ? []
    : plansForUsualLength(plans.data ?? [], todayKey, timeZone);
  return useQueries({
    queries: past.map((plan) => ({
      ...createPlanItemsQueryOptions(serviceTypeId, plan.id),
      staleTime: PAST_ITEMS_STALE_TIME_MS,
    })),
    // Waits for every plan, so the number doesn't move while it is being read.
    combine: (results) =>
      results.every(({ isSuccess }) => isSuccess)
        ? usualLength(
            item,
            results.map(({ data }) => data ?? [])
          )
        : null,
  });
};
