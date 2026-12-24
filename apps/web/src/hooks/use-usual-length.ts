import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import { usualLength } from "@pcobooster/planning-center-models/plan-item-cues";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useQueries, useQuery } from "@tanstack/react-query";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { planWindowQueryOptions } from "@/hooks/use-recent-sets";
import { currentDate } from "@/lib/clock";
import { splitSets } from "@/lib/recent-sets";

const PAST_DAYS = 30;
/** Enough services for a fair average, few enough to read when an item opens. */
const PAST_PLANS = 4;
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
      startDay: addCalendarDaysToDayKey(todayKey, -PAST_DAYS),
      days: "30",
    }),
    enabled: serviceTypeId !== null && !isRecorded,
  });
  const past = isRecorded
    ? []
    : splitSets(plans.data ?? [], todayKey, timeZone).past.slice(0, PAST_PLANS);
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
