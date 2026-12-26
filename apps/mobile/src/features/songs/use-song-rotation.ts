import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { setWindows } from "@pcobooster/planning-center-models/recent-sets";
import {
  ROTATION_WINDOWS_PER_PAGE,
  rotationOfPages,
  rotationPages,
} from "@pcobooster/planning-center-models/song-rotation";
import type { UseQueryResult } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { useProductClient } from "../../app-shell/queries";
import {
  useVisibleQueries,
  useVisibleQuery,
} from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { PAST_ITEMS_STALE_MS, planReads } from "../plan/reads";

/** Read, or failed once: a retry reads as pending again, and must not take the list away. */
const isSettled = ({
  isPending,
  errorUpdateCount,
}: Pick<UseQueryResult, "isPending" | "errorUpdateCount">): boolean =>
  !isPending || errorUpdateCount > 0;

/** The first read that failed with nothing saved to show for it. */
const failureOf = (results: readonly UseQueryResult[]): Error | null =>
  results.find(({ isError, data }) => isError && data === undefined)?.error ??
  null;

/** One service type's songs over its services around today, about eight weeks at a time. */
export const useSongRotation = () => {
  const context = useProductClient();
  const timeZone = useOrgTimeZone();
  const todayKey = formatCalendarDayInTimeZone(useClock().now(), timeZone);
  const [chosen, setChosen] = useState<string | null>(null);
  const [pages, setPages] = useState(1);
  const types = useVisibleQuery(planReads.serviceTypes(context));
  const serviceTypes = types.data ?? [];
  const serviceTypeId = chosen ?? serviceTypes[0]?.id ?? null;
  const windows = useVisibleQueries({
    queries:
      serviceTypeId === null
        ? []
        : setWindows(todayKey, pages * ROTATION_WINDOWS_PER_PAGE).map(
            (window) => planReads.window(context, serviceTypeId, window)
          ),
    combine: (results) => ({
      plans: results.map(({ data }) => data),
      settled: results.map(isSettled),
      isPending: results.some(({ isPending }) => isPending),
      error: failureOf(results),
      refetch: async () =>
        await Promise.all(
          results.map(async (result) => await result.refetch())
        ),
    }),
  });
  const pagesOfPlans = useMemo(
    () => rotationPages(windows.plans, pages, todayKey, timeZone),
    [pages, timeZone, todayKey, windows.plans]
  );
  const wanted = pagesOfPlans.at(-1) ?? { upcoming: [], past: [] };
  const runSheets = useVisibleQueries({
    queries:
      serviceTypeId === null
        ? []
        : [
            ...wanted.upcoming.map(({ id }) =>
              planReads.items(context, { serviceTypeId, planId: id })
            ),
            ...wanted.past.map(({ id }) => ({
              ...planReads.items(context, { serviceTypeId, planId: id }),
              staleTime: PAST_ITEMS_STALE_MS,
            })),
          ],
    combine: (results) => ({
      items: results.map(({ data }) => data),
      settled: results.map(isSettled),
      isPending: results.some(({ isPending }) => isPending),
      error: failureOf(results),
      /** What can have changed: the services ahead, and any that never arrived. */
      refetch: async () =>
        await Promise.all(
          results.map(async (result, index) => {
            if (index < wanted.upcoming.length || result.data === undefined) {
              await result.refetch();
            }
          })
        ),
    }),
  });
  const rotation = useMemo(
    () =>
      serviceTypeId === null
        ? null
        : rotationOfPages(
            pagesOfPlans,
            windows.settled,
            new Map(
              [...wanted.upcoming, ...wanted.past].map(({ id }, index) => [
                id,
                {
                  items: runSheets.items[index],
                  isSettled: runSheets.settled[index] ?? false,
                },
              ])
            )
          ),
    [
      pagesOfPlans,
      runSheets.items,
      runSheets.settled,
      serviceTypeId,
      wanted.past,
      wanted.upcoming,
      windows.settled,
    ]
  );
  return {
    rotation,
    timeZone,
    serviceTypes,
    serviceTypeId,
    isPending: types.isPending || windows.isPending || runSheets.isPending,
    error:
      (types.data === undefined ? types.error : null) ??
      windows.error ??
      runSheets.error,
    choose: (id: string) => {
      setChosen(id);
      setPages(1);
    },
    showEarlier: () => {
      setPages((current) => current + 1);
    },
    refresh: async () => {
      await Promise.all([
        types.refetch(),
        windows.refetch(),
        runSheets.refetch(),
      ]);
    },
  };
};

export type SongRotationModel = ReturnType<typeof useSongRotation>;
