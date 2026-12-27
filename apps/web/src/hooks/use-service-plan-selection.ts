import { callForQuery } from "@pcobooster/client/query";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import {
  joinPositions,
  statusByPlan,
} from "@pcobooster/planning-center-models/my-schedule";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import { buildServicePlanRows } from "@pcobooster/planning-center-models/service-plans";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";
import { useCallback, useDeferredValue, useMemo, useState } from "react";

import { useBrowserStorage } from "@/hooks/use-browser-storage";
import { useKeptState } from "@/hooks/use-kept-state";
import { useMyScheduledServices } from "@/hooks/use-my-scheduled-services";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import {
  createPlanOverviewQueryOptions,
  usePagePrefetch,
} from "@/hooks/use-page-prefetch";
import { usePastPlans } from "@/hooks/use-past-plans";
import { useServiceTypes } from "@/hooks/use-service-types";
import { useWeekStaffing } from "@/hooks/use-week-staffing";
import {
  readSavedAgendaWindow,
  writeSavedAgendaWindow,
} from "@/lib/agenda-cache";
import { isWaiting } from "@/lib/is-waiting";
import { matchesPlanSearch } from "@/lib/past-plans";
import { hydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import type { ServicePlanTableSelectorProps } from "@/lib/service-plan-selection";
import {
  lastDayOfWindows,
  loadsMoreAtEnd,
  readStoredServiceTypeIds,
  SERVICE_TYPE_FILTER_STORAGE_KEY,
  servicePlanWindows,
} from "@/lib/service-plan-selection";
import { productClient } from "@/product-client";

export const useServicePlanSelection = ({
  selectedServiceTypeId,
  onSelect,
}: ServicePlanTableSelectorProps) => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const serviceTypesQuery = useServiceTypes();
  const { data: serviceTypes } = serviceTypesQuery;
  const serviceTypesLoading = isWaiting(serviceTypesQuery);
  // The person's own marks read their assignments; the main agenda keeps its bounded windows.
  const myScheduledPlansQuery = useMyScheduledServices();
  const { isLoading: myScheduledPlansLoading } = myScheduledPlansQuery;
  const [searchValue, setKeptSearch] = useKeptState(
    "services.search",
    () => ""
  );
  const [searchesPast, setSearchesPast] = useKeptState(
    "services.past",
    () => false
  );
  const setSearchValue = useCallback(
    (value: string) => {
      setKeptSearch(value);
      if (value.trim() === "") {
        setSearchesPast(false);
      }
    },
    [setKeptSearch, setSearchesPast]
  );
  const deferredSearchValue = useDeferredValue(searchValue);
  const [storedIds, setStoredIds] = useBrowserStorage(
    SERVICE_TYPE_FILTER_STORAGE_KEY
  );
  const selectedServiceTypeIds = useMemo(
    () => readStoredServiceTypeIds(storedIds),
    [storedIds]
  );
  const setSelectedServiceTypeIds = useCallback(
    (ids: string[]) => {
      setStoredIds(JSON.stringify(ids));
    },
    [setStoredIds]
  );
  const [windows, setWindows] = useKeptState("services.windows", () => ({
    anchor: new Date(),
    future: 1,
    history: 0,
  }));
  const { anchor, future: futureWindows, history: historyWindows } = windows;
  const todayKey = formatCalendarDayInTimeZone(anchor, orgTimeZone);
  const requestedWindows = servicePlanWindows(
    todayKey,
    historyWindows,
    futureWindows
  );
  const startDays = requestedWindows.map((window) => window.startDay);

  const allServiceTypeIds = useMemo(
    () => (serviceTypes ?? []).map((serviceType) => serviceType.id),
    [serviceTypes]
  );
  const validServiceTypeIdSet = useMemo(
    () => new Set(allServiceTypeIds),
    [allServiceTypeIds]
  );
  const effectiveSelectedServiceTypeIds = useMemo(() => {
    if (isNonEmptyString(selectedServiceTypeId)) {
      return validServiceTypeIdSet.has(selectedServiceTypeId)
        ? [selectedServiceTypeId]
        : [];
    }

    if (selectedServiceTypeIds === null) {
      return allServiceTypeIds;
    }

    return selectedServiceTypeIds.filter((id) => validServiceTypeIdSet.has(id));
  }, [
    allServiceTypeIds,
    selectedServiceTypeId,
    selectedServiceTypeIds,
    validServiceTypeIdSet,
  ]);

  const selectedServiceTypeIdSet = useMemo(
    () => new Set(effectiveSelectedServiceTypeIds),
    [effectiveSelectedServiceTypeIds]
  );

  const selectedTypes = useMemo(
    () =>
      (serviceTypes ?? []).filter((type) =>
        selectedServiceTypeIdSet.has(type.id)
      ),
    [selectedServiceTypeIdSet, serviceTypes]
  );
  const { past, query: pastQuery } = usePastPlans(
    selectedTypes,
    startDays[0] ?? todayKey,
    orgTimeZone,
    searchesPast
  );
  const planQueryOptions = requestedWindows.flatMap(({ startDay, days }) =>
    selectedTypes.map((serviceType) => {
      const queryKey = queryKeys.planWindow(serviceType.id, startDay, days);
      const opensAgenda = startDay === todayKey;
      if (opensAgenda) {
        hydrateQueryFromCache(queryClient, queryKey, () =>
          readSavedAgendaWindow(serviceType.id, startDay, orgTimeZone)
        );
      }
      return {
        queryKey,
        queryFn: async (context: QueryFunctionContext) => {
          const plans = await callForQuery(context, productClient, (api) =>
            api.catalog.planWindow({
              params: { serviceTypeId: serviceType.id },
              query: { startDay, days },
            })
          );
          if (opensAgenda) {
            writeSavedAgendaWindow(serviceType.id, startDay, plans);
          }
          return plans;
        },
        staleTime: 5 * 60 * 1000,
      };
    })
  );
  const planQueries = useQueries({ queries: planQueryOptions });
  // Reveal a window together, so service types cannot shuffle rows under the pointer.
  const completeWindows = new Set(
    startDays.filter((_day, windowIndex) =>
      selectedTypes.every(
        (_type, typeIndex) =>
          planQueries[windowIndex * selectedTypes.length + typeIndex]?.data !==
          undefined
      )
    )
  );
  const rows = buildServicePlanRows(
    selectedTypes,
    (_type, typeIndex) =>
      startDays.flatMap((startDay, windowIndex) =>
        completeWindows.has(startDay)
          ? (planQueries[windowIndex * selectedTypes.length + typeIndex]
              ?.data ?? [])
          : []
      ),
    selectedServiceTypeIdSet
  );
  const lastWindowQueries = planQueries.slice(-selectedTypes.length);
  const normalizedSearch = deferredSearchValue.trim().toLowerCase();
  const lastRequestedDay = lastDayOfWindows(requestedWindows) ?? todayKey;
  const canAutoLoadMore =
    selectedTypes.length > 0 &&
    lastWindowQueries.every(
      (query) => query.data !== undefined && !query.isError
    ) &&
    loadsMoreAtEnd({
      windowsAhead: futureWindows,
      searching: normalizedSearch !== "",
      lastWindowHasPlans: lastWindowQueries.some(
        (query) => (query.data?.length ?? 0) > 0
      ),
      servesLater: myScheduledPlansQuery.entries.some(
        ({ serviceTypeId, sortDate }) =>
          selectedServiceTypeIdSet.has(serviceTypeId) &&
          formatCalendarDayInTimeZone(sortDate, orgTimeZone) > lastRequestedDay
      ),
    });
  const loadLaterWeeks = useCallback(() => {
    setWindows((current) => ({ ...current, future: current.future + 1 }));
  }, [setWindows]);
  const loadEarlierWeeks = useCallback(() => {
    setWindows((current) => ({ ...current, history: current.history + 1 }));
  }, [setWindows]);

  const plansLoading = planQueries.some(isWaiting);
  const failedQueries = [
    serviceTypesQuery,
    myScheduledPlansQuery,
    ...planQueries,
  ].filter((query) => query.error !== null);
  const error = failedQueries[0]?.error ?? null;
  const isRetrying = failedQueries.some((query) => query.isFetching);
  const retryFailed = () => {
    for (const query of failedQueries) {
      void query.refetch();
    }
  };
  // Service types answer at different times, and each one's plans interleave by date, so
  // showing rows as they arrive reshuffles the list under the pointer. The page stays on its
  // skeleton until every selected service type and the person's own schedule have answered,
  // then shows them together. Later, a service type added to the filter keeps the current rows
  // on screen, with the loading bar, until its plans arrive.
  const everythingLoaded =
    !serviceTypesLoading && !plansLoading && !myScheduledPlansLoading;
  const [hasLoaded, setHasLoaded] = useState(everythingLoaded);
  if (everythingLoaded && !hasLoaded) {
    setHasLoaded(true);
  }
  const isInitialLoading = !hasLoaded;
  const isRefreshing = hasLoaded && plansLoading;

  const matchesSearch = (row: ServicePlanRow) =>
    normalizedSearch === "" ||
    matchesPlanSearch(row, normalizedSearch, orgTimeZone);
  const visibleRows = rows.filter(matchesSearch);

  const needByPlan = useWeekStaffing(rows, !isInitialLoading);

  const { getIntentProps, cancelIntent } = usePagePrefetch();
  const getPlanIntentProps = useCallback(
    (row: ServicePlanRow) => getIntentProps({ page: "plan", ...row }),
    [getIntentProps]
  );
  /**
   * Opening a plan lands on its Plan items, so its data starts loading at the click, ahead of
   * the route's code. The workspace warms the other views in the speculative lane once it has
   * loaded.
   */
  const loadOpenedPlan = useCallback(
    async (row: ServicePlanRow) => {
      // The workspace's own queries own any visible loading error.
      const { teamPositions, planItems, planTimes } =
        createPlanOverviewQueryOptions(row);
      await Promise.allSettled([
        queryClient.query(teamPositions),
        queryClient.query(planItems),
        queryClient.query(planTimes),
      ]);
    },
    [queryClient]
  );

  const handleSelectRow = useCallback(
    (row: ServicePlanRow) => {
      cancelIntent();
      const plan = planQueries
        .flatMap((query) => query.data ?? [])
        .find((item) => item.id === row.planId);
      if (plan !== undefined) {
        queryClient.setQueryData(
          queryKeys.planDetails(row.serviceTypeId, row.planId),
          plan
        );
      }
      void loadOpenedPlan(row);
      onSelect({
        serviceTypeId: row.serviceTypeId,
        planId: row.planId,
      });
    },
    [cancelIntent, loadOpenedPlan, onSelect, planQueries, queryClient]
  );

  return {
    searchValue,
    setSearchValue,
    serviceTypes,
    effectiveSelectedServiceTypeIds,
    setSelectedServiceTypeIds,
    loadLaterWeeks,
    loadEarlierWeeks,
    canAutoLoadMore,
    latestStartDay: startDays.at(-1),
    searchedThrough:
      selectedTypes.length === 0
        ? null
        : lastDayOfWindows(
            requestedWindows.filter(({ startDay }) =>
              completeWindows.has(startDay)
            )
          ),
    isInitialLoading,
    isRefreshing,
    error,
    hasPlans: rows.length > 0,
    isRetrying,
    retryFailed,
    visibleRows,
    searching: normalizedSearch !== "",
    /** Past services are read only when a search asks for them. */
    pastSearch: {
      offered: normalizedSearch !== "" && selectedTypes.length > 0,
      active: searchesPast,
      rows: past?.rows.filter(matchesSearch) ?? null,
      since: past?.since ?? null,
      isFetching: pastQuery.isFetching,
      isError: pastQuery.isError,
      canGoFurther: pastQuery.hasNextPage,
      search: () => {
        if (searchesPast) {
          void pastQuery.fetchNextPage();
        } else {
          setSearchesPast(true);
        }
      },
    },
    /** Counted once the list shows, so both arrive together. */
    requestsToAnswer: isInitialLoading
      ? 0
      : joinPositions(myScheduledPlansQuery.entries).filter(
          ({ service }) => service.status === "pending"
        ).length,
    needByPlan,
    myStatusByPlan: statusByPlan(myScheduledPlansQuery.entries),
    handleSelectRow,
    getPlanIntentProps,
    orgTimeZone,
  };
};
