import { callForQuery } from "@pcobooster/client/query";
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
import { queryOptions } from "@tanstack/react-query";

import { useProductClient } from "../../../app-shell/queries";
import {
  useVisibleQueries as useQueries,
  useVisibleQuery as useQuery,
} from "../../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../../lib/environment";
import { planReads } from "../reads";
import type { PlanReadContext } from "../reads";

const PLANS_STALE_MS = 600_000;
const PAST_ITEMS_STALE_MS = 3_600_000;

const pastPlansRead = (
  { client, scope }: PlanReadContext,
  serviceTypeId: string,
  startDay: string
) =>
  queryOptions({
    queryKey: [scope, "catalog.planWindow", serviceTypeId, startDay],
    queryFn: async (context) =>
      await callForQuery(context, client, (api) =>
        api.catalog.planWindow({
          params: { serviceTypeId },
          query: { startDay, days: "30" },
        })
      ),
    staleTime: PLANS_STALE_MS,
  });

/**
 * How long an item has been running at this service type lately. Null until the last few plans
 * are read, when LIVE never recorded it, and once the item itself has been recorded.
 */
export const useUsualLength = (
  item: PlanItem,
  serviceTypeId: string
): number | null => {
  const context = useProductClient();
  const timeZone = useOrgTimeZone();
  const todayKey = formatCalendarDayInTimeZone(useClock().now(), timeZone);
  const isWanted =
    item.itemType !== "header" && (item.liveLengths ?? []).length === 0;
  const plans = useQuery({
    ...pastPlansRead(
      context,
      serviceTypeId,
      addCalendarDaysToDayKey(todayKey, -USUAL_LENGTH_DAYS)
    ),
    enabled: isWanted,
  });
  const past = isWanted
    ? plansForUsualLength(plans.data ?? [], todayKey, timeZone)
    : [];
  return useQueries({
    queries: past.map((plan) => ({
      ...planReads.items(context, { serviceTypeId, planId: plan.id }),
      staleTime: PAST_ITEMS_STALE_MS,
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
