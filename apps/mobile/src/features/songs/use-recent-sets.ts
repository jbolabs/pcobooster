import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  setWindows,
  splitSets,
} from "@pcobooster/planning-center-models/recent-sets";
import { useState } from "react";

import { useProductClient } from "../../app-shell/queries";
import {
  useVisibleQueries,
  useVisibleQuery,
} from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { planReads } from "../plan/reads";

/** One service type's plans around today, split into what's coming up and what was played. */
export const useRecentSets = () => {
  const context = useProductClient();
  const timeZone = useOrgTimeZone();
  const todayKey = formatCalendarDayInTimeZone(useClock().now(), timeZone);
  const [chosen, setChosen] = useState<string | null>(null);
  const [pastWindows, setPastWindows] = useState(1);
  const types = useVisibleQuery(planReads.serviceTypes(context));
  const serviceTypes = types.data ?? [];
  const serviceTypeId = chosen ?? serviceTypes[0]?.id ?? null;
  const days = setWindows(todayKey, pastWindows);
  const windows = useVisibleQueries({
    queries:
      serviceTypeId === null
        ? []
        : days.map((window) =>
            planReads.window(context, serviceTypeId, window)
          ),
    combine: (results) => ({
      plans: results.flatMap(({ data }) => data ?? []),
      isPending: results.some(({ isPending }) => isPending),
      error: results.find(({ isError }) => isError)?.error ?? null,
      refetch: async () =>
        await Promise.all(
          results.map(async (result) => await result.refetch())
        ),
    }),
  });
  return {
    ...splitSets(windows.plans, todayKey, timeZone),
    timeZone,
    /** The first day read so far. */
    earliestDay: days.at(-1)?.startDay ?? todayKey,
    serviceTypes,
    serviceTypeId,
    isPending: types.isPending || windows.isPending,
    error: types.error ?? windows.error,
    choose: (id: string) => {
      setChosen(id);
      setPastWindows(1);
    },
    showEarlier: () => {
      setPastWindows((current) => current + 1);
    },
    refresh: async () => {
      await Promise.all([types.refetch(), windows.refetch()]);
    },
  };
};

export type RecentSetsModel = ReturnType<typeof useRecentSets>;
