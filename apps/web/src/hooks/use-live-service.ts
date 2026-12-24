import { callForQuery } from "@pcobooster/client/query";
import {
  followLiveService,
  livePollInterval,
} from "@pcobooster/planning-center-models/live-service";
import type { LiveRecord } from "@pcobooster/planning-center-models/live-service";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { usePlanItems } from "@/hooks/use-plan-items";
import { usePlanTimes } from "@/hooks/use-plan-times";
import { currentDate } from "@/lib/clock";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

const TICK_MS = 250;
const MS_PER_SECOND = 1000;
/** Changes to the order reach the screen within a minute, without anyone refreshing. */
const ORDER_REFRESH_MS = 60 * MS_PER_SECOND;
const STALE_AFTER_MS = 20 * MS_PER_SECOND;

const readSeconds = (): number =>
  Math.floor(currentDate().getTime() / MS_PER_SECOND);

/** The device's clock, one render a second. */
const useSeconds = (): number => {
  const [seconds, setSeconds] = useState(readSeconds);
  useEffect(() => {
    const timer = setInterval(() => {
      setSeconds(readSeconds());
    }, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return seconds;
};

const NO_ITEMS: readonly PlanItem[] = [];
const NO_RECORDS: readonly LiveRecord[] = [];

/** The plan followed through Services LIVE: asks every few seconds, counts down in between. */
export const useLiveService = (serviceTypeId: string, planId: string) => {
  const seconds = useSeconds();
  const itemsQuery = usePlanItems(serviceTypeId, planId);
  const timesQuery = usePlanTimes(serviceTypeId, planId);
  const items = itemsQuery.data ?? NO_ITEMS;
  const times = timesQuery.data;

  const follow = (records: readonly LiveRecord[], now: Date) =>
    times === undefined
      ? null
      : followLiveService({ items, times, records, now });

  const liveQuery = useQuery({
    queryKey: queryKeys.planLive(serviceTypeId, planId),
    queryFn: async (context) => {
      const { itemTimes, readAt } = await callForQuery(
        context,
        productClient,
        (api) => api.planLive.read({ params: { serviceTypeId, planId } })
      );
      const receivedAt = currentDate().getTime();
      return {
        records: itemTimes,
        receivedAt,
        /** How far this device's clock is behind the server's. */
        clockOffset: readAt.getTime() - receivedAt,
      };
    },
    refetchInterval: ({ state }) => {
      const now = new Date(
        currentDate().getTime() + (state.data?.clockOffset ?? 0)
      );
      return livePollInterval(
        follow(state.data?.records ?? NO_RECORDS, now),
        now
      );
    },
    refetchOnWindowFocus: "always",
  });

  const { refetch: refetchItems } = itemsQuery;
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refetchItems();
      }
    }, ORDER_REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, [refetchItems]);

  const live = liveQuery.data;
  const deviceNow = seconds * MS_PER_SECOND;
  const now = new Date(deviceNow + (live?.clockOffset ?? 0));
  const queries = [itemsQuery, timesQuery, liveQuery];
  const failed = queries.find(
    (query) => query.data === undefined && query.error !== null
  );
  return {
    items,
    now,
    isLoading: queries.some((query) => query.data === undefined),
    error: failed?.error ?? null,
    isRetrying: queries.some((query) => query.isFetching),
    handleRetry: () => {
      for (const query of queries) {
        if (query.data === undefined) {
          void query.refetch();
        }
      }
    },
    /** The last reads failed, so what's on may have moved on. */
    isBehindLive:
      live !== undefined &&
      liveQuery.failureCount > 0 &&
      deviceNow - live.receivedAt > STALE_AFTER_MS,
    service: live === undefined ? null : follow(live.records, now),
  };
};
