import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type {
  PlanDayGroup,
  ServicePlanRow,
} from "@pcobooster/planning-center-models/service-plans";
import {
  formatPlanDate,
  formatPlanDateTile,
  formatPlanDetail,
  formatPlanRelativeDay,
  groupPlansByMonthAndDay,
} from "@pcobooster/planning-center-models/service-plans";
import { Link } from "@tanstack/react-router";
import { CalendarCheck, ChevronRight, Search } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";

import { LoadErrorAlert, LoadErrorPage } from "@/components/load-error";
import { PageScrollArea } from "@/components/page-shell";
import { NewPlanButton } from "@/components/schedule/new-plan-button";
import { ServiceTypeMultiSelect } from "@/components/service-type-multi-select";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Item } from "@/components/ui/item";
import { LoadingBar } from "@/components/ui/loading-bar";
import { MiddleTruncate } from "@/components/ui/middle-truncate";
import {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeading,
} from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { useEarlierPlansIntent } from "@/hooks/use-earlier-plans-intent";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useListHotkeys } from "@/hooks/use-list-hotkeys";
import { useServicePlanSelection } from "@/hooks/use-service-plan-selection";
import { currentDate } from "@/lib/clock";
import { listRowProps, pageSearchProps } from "@/lib/list-navigation";
import type { ServicePlanTableSelectorProps } from "@/lib/service-plan-selection";
import { cn } from "@/lib/utils";

interface PlanListProps {
  isInitialLoading: boolean;
  visibleRows: ServicePlanRow[];
  selectedPlanId: string | null;
  myScheduledPlanIdSet: Set<string>;
  handleSelectRow: (row: ServicePlanRow) => void;
  getPlanIntentProps: GetIntentPrefetchProps<ServicePlanRow>;
  orgTimeZone: string;
}

/** "Sun 27" in two fixed columns, so days line up down the month. */
const PlanDay = ({
  date,
  orgTimeZone,
  isToday,
}: {
  date: Date;
  orgTimeZone: string;
  isToday: boolean;
}) => {
  const { weekday, day } = formatPlanDateTile(date, orgTimeZone);
  return (
    <span
      aria-hidden
      className={cn(
        "flex w-17 shrink-0 items-center gap-2 pl-3.5 text-sm tabular-nums",
        isToday && "text-status-info"
      )}
    >
      <span className={cn("w-7", !isToday && "text-muted-foreground")}>
        {weekday}
      </span>
      <span className="font-semibold">{day}</span>
    </span>
  );
};

/** A dot and words on wider screens; just the dot on phones, where titles need the room. */
const ScheduledMark = () => (
  <span
    aria-hidden
    className="text-status-confirmed inline-flex shrink-0 items-center gap-2 text-sm font-medium"
  >
    <span className="bg-status-confirmed size-2 rounded-full" />
    <span className="max-sm:hidden">You&apos;re on</span>
  </span>
);

const PlanAgendaRow = ({
  row,
  isActive,
  isScheduledForCurrentUser,
  onSelect,
  getPlanIntentProps,
  orgTimeZone,
}: {
  row: ServicePlanRow;
  isActive: boolean;
  isScheduledForCurrentUser: boolean;
  onSelect: (row: ServicePlanRow) => void;
  getPlanIntentProps: GetIntentPrefetchProps<ServicePlanRow>;
  orgTimeZone: string;
}) => {
  const detail = formatPlanDetail(row);
  const label = `${row.serviceTypeName}, ${formatPlanDate(row.sortDate, orgTimeZone)}`;
  return (
    <Item
      size="flush"
      variant={isActive ? "muted" : "default"}
      render={
        <button
          type="button"
          {...listRowProps}
          data-plan-key={`${row.serviceTypeId}:${row.planId}`}
          aria-current={isActive ? "page" : undefined}
          aria-label={
            isScheduledForCurrentUser ? `${label}: you are scheduled` : label
          }
        />
      }
      {...getPlanIntentProps(row)}
      onClick={() => {
        onSelect(row);
      }}
    >
      <span className="flex min-w-0 flex-1 flex-col md:flex-row md:items-baseline md:gap-4">
        <span className="truncate text-sm font-medium md:w-48 md:shrink-0">
          {row.serviceTypeName}
        </span>
        {detail === null ? null : (
          <span className="text-muted-foreground block min-w-0 flex-1 text-sm">
            <MiddleTruncate text={detail} />
          </span>
        )}
      </span>
      {isScheduledForCurrentUser ? <ScheduledMark /> : null}
      <ChevronRight
        className="text-muted-foreground/60 size-4 shrink-0 md:opacity-0 md:group-hover/item:opacity-100 md:group-focus-visible/item:opacity-100"
        aria-hidden
      />
    </Item>
  );
};

const PlanAgendaDay = ({
  day,
  todayKey,
  selectedPlanId,
  myScheduledPlanIdSet,
  handleSelectRow,
  getPlanIntentProps,
  orgTimeZone,
}: Omit<PlanListProps, "isInitialLoading" | "visibleRows"> & {
  day: PlanDayGroup;
  todayKey: string;
}) => (
  <li className="flex">
    <PlanDay
      date={day.date}
      orgTimeZone={orgTimeZone}
      isToday={day.dayKey === todayKey}
    />
    <ul className="divide-border/60 flex min-w-0 flex-1 flex-col divide-y">
      {day.rows.map((row) => (
        <li key={`${row.serviceTypeId}:${row.planId}`}>
          <PlanAgendaRow
            row={row}
            isActive={row.planId === selectedPlanId}
            isScheduledForCurrentUser={myScheduledPlanIdSet.has(row.planId)}
            onSelect={handleSelectRow}
            getPlanIntentProps={getPlanIntentProps}
            orgTimeZone={orgTimeZone}
          />
        </li>
      ))}
    </ul>
  </li>
);

const planAgendaSkeletonDays = [2, 1, 3, 1, 2, 1];

export const PlanAgendaSkeleton = () => (
  <div className="flex flex-col">
    <Skeleton variant="text" className="mt-4 mb-3 h-3.5 w-28" />
    <Panel>
      <PanelBody>
        {planAgendaSkeletonDays.map((rowCount, dayIndex) => (
          <div key={dayIndex} className="flex">
            <div className="flex w-17 shrink-0 items-center pl-3.5">
              <Skeleton variant="text" className="h-3.5 w-11" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              {Array.from({ length: rowCount }, (_, rowIndex) => (
                <div
                  key={rowIndex}
                  className="flex min-h-14 flex-col justify-center gap-2 px-3.5 md:min-h-11 md:flex-row md:items-center md:justify-start"
                >
                  <Skeleton variant="text" className="h-3.5 w-36" />
                  <Skeleton variant="text" className="h-3.5 w-56 max-w-full" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </PanelBody>
    </Panel>
  </div>
);

const PlanListEmpty = ({
  title,
  description,
}: {
  title: string;
  description: string;
}) => (
  <div className="py-10">
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Search />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  </div>
);

const PlanAgenda = ({
  isInitialLoading,
  visibleRows,
  ...dayProps
}: PlanListProps) => {
  if (isInitialLoading) {
    return <PlanAgendaSkeleton />;
  }
  if (visibleRows.length === 0) {
    return (
      <PlanListEmpty
        title="No matching plans"
        description="Adjust the search or service types, or load more weeks."
      />
    );
  }
  const todayKey = formatCalendarDayInTimeZone(
    currentDate(),
    dayProps.orgTimeZone
  );
  return groupPlansByMonthAndDay(visibleRows, dayProps.orgTimeZone).map(
    (month) => (
      <section key={month.heading} aria-label={month.heading}>
        <h2 className="bg-background text-foreground sticky top-[var(--plan-list-sticky-offset,0px)] z-[5] -mx-4 px-4 pt-3 pb-2 text-sm font-medium md:top-0 md:mx-0 md:px-0">
          {month.heading}
        </h2>
        <Panel render={<div />}>
          <PanelBody render={<ul />}>
            {month.days.map((day) => (
              <PlanAgendaDay
                key={day.dayKey}
                day={day}
                todayKey={todayKey}
                {...dayProps}
              />
            ))}
          </PanelBody>
        </Panel>
      </section>
    )
  );
};

interface MyScheduledServicesProps {
  rows: ServicePlanRow[];
  pendingCount: number;
  isLoading: boolean;
  onSelect: (row: ServicePlanRow) => void;
  getPlanIntentProps: GetIntentPrefetchProps<ServicePlanRow>;
  orgTimeZone: string;
}

const myServiceCellClass = "w-[min(13rem,56vw)] shrink-0 snap-start md:w-auto";

const MyScheduledServices = ({
  rows,
  pendingCount,
  isLoading,
  onSelect,
  getPlanIntentProps,
  orgTimeZone,
}: MyScheduledServicesProps) => {
  if (!isLoading && rows.length === 0) {
    return null;
  }

  const now = currentDate();
  return (
    <Panel data-tour="your-services" className="shrink-0">
      <PanelHeading
        icon={<CalendarCheck />}
        title="Your services"
        action={
          pendingCount > 0 ? (
            <Link
              to="/my-schedule"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              <span className="text-status-scheduled">
                {pendingCount} to answer
              </span>
              <ChevronRight aria-hidden data-icon="inline-end" />
            </Link>
          ) : undefined
        }
      />
      <PanelBody>
        <div className="no-scrollbar snap-x overflow-x-auto overscroll-x-contain">
          <PanelCells className="max-md:flex md:grid-cols-2 lg:grid-cols-4">
            {isLoading
              ? Array.from({ length: 4 }, (_, index) => (
                  <li key={index} className={cn(myServiceCellClass, "p-3.5")}>
                    <Skeleton variant="text" className="mb-2 h-3.5 w-20" />
                    <Skeleton variant="text" className="h-3.5 w-32" />
                  </li>
                ))
              : rows.map((row) => (
                  <li
                    key={`${row.serviceTypeId}:${row.planId}`}
                    className={myServiceCellClass}
                  >
                    <Item
                      size="flush"
                      className="h-full"
                      render={
                        <button
                          type="button"
                          aria-label={`${row.serviceTypeName}, ${formatPlanDate(row.sortDate, orgTimeZone)}`}
                        />
                      }
                      {...getPlanIntentProps(row)}
                      onClick={() => {
                        onSelect(row);
                      }}
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex items-baseline justify-between gap-2 text-sm font-semibold tabular-nums">
                          {formatCalendarDateLabel(
                            row.sortDate,
                            orgTimeZone,
                            "weekdayMonthDay"
                          )}
                          <span className="text-status-confirmed truncate text-xs font-medium">
                            {formatPlanRelativeDay(
                              row.sortDate,
                              now,
                              orgTimeZone
                            )}
                          </span>
                        </span>
                        <span className="truncate text-sm">
                          {row.serviceTypeName}
                        </span>
                      </span>
                    </Item>
                  </li>
                ))}
          </PanelCells>
        </div>
      </PanelBody>
    </Panel>
  );
};

export const ServicePlanTableSelector = ({
  selectedServiceTypeId,
  selectedPlanId,
  isNavigating = false,
  onSelect,
}: ServicePlanTableSelectorProps) => {
  useListHotkeys();
  const {
    searchValue,
    setSearchValue,
    serviceTypes,
    effectiveSelectedServiceTypeIds,
    setSelectedServiceTypeIds,
    loadLaterWeeks,
    loadEarlierWeeks,
    canAutoLoadMore,
    latestStartDay,
    isInitialLoading,
    isRefreshing,
    error,
    hasPlans,
    isRetrying,
    retryFailed,
    visibleRows,
    myScheduledRows,
    myPendingRequestCount,
    myScheduledPlanIdSet,
    handleSelectRow,
    getPlanIntentProps,
    orgTimeZone,
  } = useServicePlanSelection({
    selectedServiceTypeId,
    selectedPlanId,
    onSelect,
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const laterRef = useRef<HTMLDivElement>(null);
  const earlierRequestPending = useRef(false);
  const earlierAnchor = useRef<{
    element: Element;
    top: number;
    scrollPosition: number;
  } | null>(null);
  useEffect(() => {
    const target = laterRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          loadLaterWeeks();
        }
      },
      { rootMargin: "0px 0px 160px 0px" }
    );
    if (
      target !== null &&
      !isInitialLoading &&
      !isRefreshing &&
      canAutoLoadMore &&
      error === null &&
      latestStartDay !== undefined
    ) {
      observer.observe(target);
    }
    return () => {
      observer.disconnect();
    };
  }, [
    canAutoLoadMore,
    error,
    isInitialLoading,
    isRefreshing,
    loadLaterWeeks,
    latestStartDay,
  ]);

  useLayoutEffect(() => {
    const anchor = earlierAnchor.current;
    const scroller = scrollRef.current;
    if (isRefreshing) {
      return;
    }
    earlierRequestPending.current = false;
    if (
      visibleRows.length === 0 ||
      anchor === null ||
      scroller === null ||
      !anchor.element.isConnected
    ) {
      earlierAnchor.current = null;
      return;
    }
    const scrollsHere = getComputedStyle(scroller).overflowY === "auto";
    const scrollPosition = scrollsHere ? scroller.scrollTop : window.scrollY;
    const delta =
      anchor.element.getBoundingClientRect().top -
      anchor.top +
      scrollPosition -
      anchor.scrollPosition;
    if (scrollsHere) {
      scroller.scrollTop += delta;
    } else {
      window.scrollBy(0, delta);
    }
    earlierAnchor.current = null;
  }, [isRefreshing, visibleRows]);

  const showEarlierWeeks = () => {
    if (earlierRequestPending.current) {
      return;
    }
    earlierRequestPending.current = true;
    const scroller = scrollRef.current;
    if (scroller !== null) {
      const top = Math.max(0, scroller.getBoundingClientRect().top);
      const element = [...scroller.querySelectorAll("[data-plan-key]")].find(
        (row) => row.getBoundingClientRect().bottom > top
      );
      if (element !== undefined) {
        earlierAnchor.current = {
          element,
          top: element.getBoundingClientRect().top,
          scrollPosition:
            getComputedStyle(scroller).overflowY === "auto"
              ? scroller.scrollTop
              : window.scrollY,
        };
      }
    }
    loadEarlierWeeks();
  };
  useEarlierPlansIntent({
    scrollRef,
    enabled:
      !isInitialLoading &&
      !isRefreshing &&
      error === null &&
      effectiveSelectedServiceTypeIds.length > 0 &&
      searchValue.trim() === "",
    onEarlier: showEarlierWeeks,
  });
  return (
    <div className="flex flex-col gap-4 md:h-full md:min-h-0">
      <h1 className="sr-only">Services</h1>
      {error !== null && hasPlans ? (
        <LoadErrorAlert
          title="Couldn't load some services"
          error={error}
          retrying={isRetrying}
          onRetry={retryFailed}
        />
      ) : null}
      <MyScheduledServices
        rows={myScheduledRows}
        pendingCount={myPendingRequestCount}
        isLoading={isInitialLoading}
        onSelect={handleSelectRow}
        getPlanIntentProps={getPlanIntentProps}
        orgTimeZone={orgTimeZone}
      />

      <div className="flex flex-col [--plan-list-sticky-offset:6.25rem] md:min-h-0 md:flex-1">
        <div
          data-tour="plan-search"
          className="bg-background sticky top-0 z-10 -mx-4 flex shrink-0 flex-wrap gap-2 px-4 py-2 md:static md:mx-0 md:flex-nowrap md:bg-transparent md:px-0 md:pt-0 md:pb-1"
        >
          <InputGroup className="w-full md:min-w-0 md:flex-1">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              {...pageSearchProps}
              enterKeyHint="search"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={searchValue}
              onChange={(event) => {
                setSearchValue(event.target.value);
              }}
              placeholder="Search plans, series, or dates"
              aria-label="Search services and plans"
            />
          </InputGroup>

          <div className="min-w-0 flex-1 md:w-45 md:flex-none">
            <ServiceTypeMultiSelect
              options={serviceTypes ?? []}
              selectedIds={effectiveSelectedServiceTypeIds}
              onChange={setSelectedServiceTypeIds}
            />
          </div>
          <NewPlanButton
            serviceTypes={serviceTypes ?? []}
            shownServiceTypeIds={effectiveSelectedServiceTypeIds}
          />
        </div>

        <LoadingBar
          active={isNavigating || isRefreshing}
          className="shrink-0"
        />

        <PageScrollArea ref={scrollRef}>
          <div className="[overflow-anchor:none]">
            {error !== null && !hasPlans && !isInitialLoading ? (
              <LoadErrorPage
                title="Couldn't load services"
                error={error}
                retrying={isRetrying}
                onRetry={retryFailed}
              />
            ) : (
              <PlanAgenda
                isInitialLoading={isInitialLoading}
                visibleRows={visibleRows}
                selectedPlanId={selectedPlanId}
                myScheduledPlanIdSet={myScheduledPlanIdSet}
                handleSelectRow={handleSelectRow}
                getPlanIntentProps={getPlanIntentProps}
                orgTimeZone={orgTimeZone}
              />
            )}
            {isInitialLoading || error !== null ? null : (
              <div ref={laterRef} className="flex justify-center py-4">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={
                    isRefreshing || effectiveSelectedServiceTypeIds.length === 0
                  }
                  onClick={loadLaterWeeks}
                >
                  {isRefreshing ? "Loading services…" : "Load next 2 weeks"}
                </Button>
              </div>
            )}
          </div>
        </PageScrollArea>
      </div>
    </div>
  );
};
