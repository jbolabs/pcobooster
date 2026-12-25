import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type { MyScheduleStatus } from "@pcobooster/planning-center-models/my-schedule";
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
import { CalendarCheck, ChevronRight, Columns3, Search } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";

import { LoadErrorAlert, LoadErrorPage } from "@/components/load-error";
import { NoResultsNotice } from "@/components/no-results-notice";
import { PageScrollArea } from "@/components/page-shell";
import { NewPlanButton } from "@/components/schedule/new-plan-button";
import { PlanAgendaSkeleton } from "@/components/schedule/schedule-skeletons";
import { ServiceTypeMultiSelect } from "@/components/service-type-multi-select";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  Empty,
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
import { isPlainClick } from "@/lib/plain-click";
import { planWorkspaceLink } from "@/lib/schedule-navigation";
import type { ServicePlanTableSelectorProps } from "@/lib/service-plan-selection";
import { formatDayKey } from "@/lib/team-health";
import { cn } from "@/lib/utils";

interface PlanListProps {
  isInitialLoading: boolean;
  visibleRows: ServicePlanRow[];
  /** The last day listed so far; null when no service type is selected. */
  searchedThrough: string | null;
  selectedPlanId: string | null;
  /** The person's own answer on each plan that has them. */
  myStatusByPlan: ReadonlyMap<string, MyScheduleStatus>;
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

const scheduledMarks: Record<
  MyScheduleStatus,
  {
    readonly text: string;
    readonly description: string;
    readonly className: string;
    readonly dotClassName: string;
  }
> = {
  confirmed: {
    text: "You’re on",
    description: "you are scheduled",
    className: "text-status-confirmed",
    dotClassName: "bg-status-confirmed-bright",
  },
  pending: {
    text: "Unanswered",
    description: "waiting for your answer",
    className: "text-status-scheduled",
    dotClassName: "bg-status-scheduled-bright",
  },
};

/** A dot and words on wider screens; just the dot on phones, where titles need the room. */
const ScheduledMark = ({ status }: { status: MyScheduleStatus }) => {
  const { text, className, dotClassName } = scheduledMarks[status];
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center gap-2 text-sm font-medium",
        className
      )}
    >
      <span className={cn("size-2 rounded-full", dotClassName)} />
      <span className="max-sm:hidden">{text}</span>
    </span>
  );
};

const PlanAgendaRow = ({
  row,
  isActive,
  myStatus,
  onSelect,
  getPlanIntentProps,
  orgTimeZone,
}: {
  row: ServicePlanRow;
  isActive: boolean;
  myStatus: MyScheduleStatus | null;
  onSelect: (row: ServicePlanRow) => void;
  getPlanIntentProps: GetIntentPrefetchProps<ServicePlanRow>;
  orgTimeZone: string;
}) => {
  const detail = formatPlanDetail(row);
  const label = [
    row.serviceTypeName,
    formatPlanDate(row.sortDate, orgTimeZone),
    detail,
  ]
    .filter((part) => part !== null)
    .join(", ");
  return (
    <Item
      size="flush"
      variant={isActive ? "muted" : "default"}
      render={
        <Link
          {...planWorkspaceLink(row.serviceTypeId, row.planId)}
          {...listRowProps}
          data-plan-key={`${row.serviceTypeId}:${row.planId}`}
          aria-current={isActive ? "page" : undefined}
          aria-label={
            myStatus === null
              ? label
              : `${label}: ${scheduledMarks[myStatus].description}`
          }
        />
      }
      {...getPlanIntentProps(row)}
      onClick={(event) => {
        if (isPlainClick(event)) {
          event.preventDefault();
          onSelect(row);
        }
      }}
    >
      <span className="flex min-w-0 flex-1 flex-col md:flex-row md:items-baseline md:gap-4">
        <span className="truncate text-sm font-medium md:w-36 md:shrink-0 lg:w-48 xl:w-64">
          {row.serviceTypeName}
        </span>
        {detail === null ? null : (
          <span className="text-muted-foreground block min-w-0 truncate text-sm md:flex-1">
            {detail}
          </span>
        )}
      </span>
      {myStatus === null ? null : <ScheduledMark status={myStatus} />}
      <ChevronRight
        className="text-muted-foreground/60 size-4 shrink-0 md:hidden"
        aria-hidden
      />
    </Item>
  );
};

/** On the day, straight to what whoever leads needs: the brief, and the service as it runs. */
const TodayLinks = ({ row }: { row: ServicePlanRow }) => {
  const plan = { serviceTypeId: row.serviceTypeId, planId: row.planId };
  return (
    <div className="flex shrink-0 gap-2 px-3.5 max-md:pb-3">
      <Link
        to="/services/$serviceTypeId/plans/$planId/$view"
        params={{ ...plan, view: "brief" }}
        aria-label={`Brief, ${row.serviceTypeName}`}
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        Brief
      </Link>
      <Link
        to="/services/$serviceTypeId/plans/$planId/live"
        params={plan}
        aria-label={`Live, ${row.serviceTypeName}`}
        className={buttonVariants({ size: "sm" })}
      >
        Live
      </Link>
    </div>
  );
};

const PlanAgendaDay = ({
  day,
  todayKey,
  selectedPlanId,
  myStatusByPlan,
  handleSelectRow,
  getPlanIntentProps,
  orgTimeZone,
}: Omit<
  PlanListProps,
  "isInitialLoading" | "visibleRows" | "searchedThrough"
> & {
  day: PlanDayGroup;
  todayKey: string;
}) => {
  const isToday = day.dayKey === todayKey;
  return (
    <li className="flex">
      <PlanDay date={day.date} orgTimeZone={orgTimeZone} isToday={isToday} />
      <ul className="divide-border/60 flex min-w-0 flex-1 flex-col divide-y">
        {day.rows.map((row) => (
          <li
            key={`${row.serviceTypeId}:${row.planId}`}
            className={cn(isToday && "md:flex md:items-center")}
          >
            <PlanAgendaRow
              row={row}
              isActive={row.planId === selectedPlanId}
              myStatus={myStatusByPlan.get(row.planId) ?? null}
              onSelect={handleSelectRow}
              getPlanIntentProps={getPlanIntentProps}
              orgTimeZone={orgTimeZone}
            />
            {isToday ? <TodayLinks row={row} /> : null}
          </li>
        ))}
      </ul>
    </li>
  );
};

const PlanListEmpty = ({ title }: { title: string }) => (
  <div className="py-10">
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Search />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <NoResultsNotice />
      </EmptyHeader>
    </Empty>
  </div>
);

type AgendaDayProps = Omit<
  PlanListProps,
  "isInitialLoading" | "visibleRows" | "searchedThrough"
>;

const PlanMonths = ({
  rows,
  ...dayProps
}: AgendaDayProps & { rows: readonly ServicePlanRow[] }) => {
  const todayKey = formatCalendarDayInTimeZone(
    currentDate(),
    dayProps.orgTimeZone
  );
  return groupPlansByMonthAndDay(rows, dayProps.orgTimeZone).map((month) => (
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
  ));
};

const PlanAgenda = ({
  isInitialLoading,
  visibleRows,
  searchedThrough,
  ...dayProps
}: PlanListProps) => {
  if (isInitialLoading) {
    return <PlanAgendaSkeleton />;
  }
  if (visibleRows.length === 0) {
    return (
      <PlanListEmpty
        title={
          searchedThrough === null
            ? "No service types selected"
            : `No matching plans through ${formatDayKey(searchedThrough)}`
        }
      />
    );
  }
  return <PlanMonths rows={visibleRows} {...dayProps} />;
};

type PastSearch = ReturnType<typeof useServicePlanSelection>["pastSearch"];

/** What a search finds before the agenda's first day, latest first. */
const PastServices = ({
  pastSearch: { rows, since },
  ...dayProps
}: AgendaDayProps & { pastSearch: PastSearch }) => {
  if (rows === null) {
    return null;
  }
  if (rows.length === 0) {
    return (
      <PlanListEmpty
        title={
          since === null
            ? "No matching past services"
            : `No matching services since ${formatPlanDate(new Date(`${since}T12:00:00Z`), "UTC")}`
        }
      />
    );
  }
  return (
    <section aria-label="Past services" className="pt-4">
      <PlanMonths rows={rows} {...dayProps} />
    </section>
  );
};

const pastSearchLabel = ({ isFetching, isError, active }: PastSearch) => {
  if (isFetching) {
    return "Searching past services…";
  }
  if (isError) {
    return "Couldn’t search past services. Try again";
  }
  return active ? "Search further back" : "Search past services";
};

/** The two ways past the end of the list: further ahead, and for a search, back in time. */
const AgendaFooter = ({
  laterRef,
  isRefreshing,
  canLoadLater,
  onLoadLater,
  pastSearch,
}: {
  laterRef: RefObject<HTMLDivElement | null>;
  isRefreshing: boolean;
  canLoadLater: boolean;
  onLoadLater: () => void;
  pastSearch: PastSearch;
}) => {
  const { offered, active, canGoFurther, isFetching, isError } = pastSearch;
  const canSearchPast =
    offered && (!active || canGoFurther || isFetching || isError);
  return (
    <div ref={laterRef} className="flex flex-wrap justify-center gap-2 py-4">
      {active ? null : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isRefreshing || !canLoadLater}
          onClick={onLoadLater}
        >
          {isRefreshing ? "Loading services…" : "Load next 2 weeks"}
        </Button>
      )}
      {canSearchPast ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isFetching}
          onClick={() => {
            pastSearch.search();
          }}
        >
          {pastSearchLabel(pastSearch)}
        </Button>
      ) : null}
    </div>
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
                        <Link
                          {...planWorkspaceLink(row.serviceTypeId, row.planId)}
                          aria-label={`${row.serviceTypeName}, ${formatPlanDate(row.sortDate, orgTimeZone)}`}
                        />
                      }
                      {...getPlanIntentProps(row)}
                      onClick={(event) => {
                        if (isPlainClick(event)) {
                          event.preventDefault();
                          onSelect(row);
                        }
                      }}
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm font-semibold tabular-nums">
                          {formatCalendarDateLabel(
                            row.sortDate,
                            orgTimeZone,
                            "weekdayMonthDay"
                          )}
                          <span className="text-status-confirmed text-xs font-medium">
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

/** Weeks shows one service type at a time; its page switches between them. */
const WeeksLink = ({
  selectedIds,
  serviceTypes,
}: {
  selectedIds: readonly string[];
  serviceTypes: readonly { id: string }[] | undefined;
}) => {
  const serviceTypeId = selectedIds[0] ?? serviceTypes?.[0]?.id;
  return serviceTypeId === undefined ? null : (
    <Link
      to="/services/$serviceTypeId"
      params={{ serviceTypeId }}
      className={buttonVariants({ variant: "secondary" })}
    >
      <Columns3 aria-hidden />
      Weeks
    </Link>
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
    searchedThrough,
    isInitialLoading,
    isRefreshing,
    error,
    hasPlans,
    isRetrying,
    retryFailed,
    visibleRows,
    pastSearch,
    myScheduledRows,
    myPendingRequestCount,
    myStatusByPlan,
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
  const failedToOpen = error !== null && !hasPlans && !isInitialLoading;
  // Once past services are searched, an empty stretch ahead has nothing left to say.
  const showsAgenda =
    !failedToOpen && !(pastSearch.active && visibleRows.length === 0);
  const dayProps = {
    selectedPlanId,
    myStatusByPlan,
    handleSelectRow,
    getPlanIntentProps,
    orgTimeZone,
  };
  return (
    <div className="flex flex-col gap-4 md:h-full md:min-h-0">
      <h1 className="sr-only">Services</h1>
      {error !== null && hasPlans ? (
        <LoadErrorAlert
          title="Couldn’t load some services"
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
          className="bg-background sticky top-0 z-10 -mx-4 flex shrink-0 flex-wrap gap-2 px-4 py-2 md:static md:mx-0 md:bg-transparent md:px-0 md:pt-0 md:pb-1 lg:flex-nowrap"
        >
          <InputGroup className="w-full lg:min-w-0 lg:flex-1">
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

          <div className="min-w-28 flex-1 lg:w-45 lg:flex-none">
            <ServiceTypeMultiSelect
              options={serviceTypes ?? []}
              selectedIds={effectiveSelectedServiceTypeIds}
              onChange={setSelectedServiceTypeIds}
            />
          </div>
          <WeeksLink
            selectedIds={effectiveSelectedServiceTypeIds}
            serviceTypes={serviceTypes}
          />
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
            {failedToOpen ? (
              <LoadErrorPage
                title="Couldn’t load services"
                error={error}
                retrying={isRetrying}
                onRetry={retryFailed}
              />
            ) : null}
            {showsAgenda ? (
              <PlanAgenda
                isInitialLoading={isInitialLoading}
                visibleRows={visibleRows}
                searchedThrough={searchedThrough}
                {...dayProps}
              />
            ) : null}
            {pastSearch.active ? (
              <PastServices pastSearch={pastSearch} {...dayProps} />
            ) : null}
            {isInitialLoading || error !== null ? null : (
              <AgendaFooter
                laterRef={laterRef}
                isRefreshing={isRefreshing}
                canLoadLater={effectiveSelectedServiceTypeIds.length > 0}
                onLoadLater={loadLaterWeeks}
                pastSearch={pastSearch}
              />
            )}
          </div>
        </PageScrollArea>
      </div>
    </div>
  );
};
