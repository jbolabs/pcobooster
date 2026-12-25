import { orgCalendarDaysBetween } from "@pcobooster/planning-center-models/calendar";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type {
  Plan,
  ServiceType,
} from "@pcobooster/planning-center-models/types";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Pencil, Radio } from "lucide-react";
import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { toast } from "sonner";

import { PlanAccessNotice } from "@/components/access/access-notices";
import { BackToServices } from "@/components/back-to-services";
import { LoadErrorPage } from "@/components/load-error";
import { MobileHeader } from "@/components/mobile-menu";
import { NotFoundMessage } from "@/components/not-found-message";
import { PageShell } from "@/components/page-shell";
import { planViewIcons } from "@/components/plan-view-icons";
import { MobilePlanViewTabs } from "@/components/plan-view-tabs";
import { PlanningCenterServicesIcon } from "@/components/planning-center-services-icon";
import { PracticeTab } from "@/components/practice/practice-tab";
import { QueryDataBoundary } from "@/components/query-data-boundary";
import { EarlierTeamButton } from "@/components/schedule/earlier-team-dialog";
import { FillLineupButton } from "@/components/schedule/fill-lineup-dialog";
import { LineupTab } from "@/components/schedule/lineup-tab";
import { LineupPeople } from "@/components/schedule/people-to-check-list";
import { PlanBriefTab } from "@/components/schedule/plan-brief-tab";
import type { BriefHeading } from "@/components/schedule/plan-brief-tab";
import {
  MobilePlanBack,
  PlanHeaderFallback,
} from "@/components/schedule/plan-header-fallback";
import {
  PlanNeighborList,
  PlanSwitcher,
} from "@/components/schedule/plan-neighbors";
import { PlanOverviewTab } from "@/components/schedule/plan-overview-tab";
import { PlanTab } from "@/components/schedule/plan-tab";
import {
  PlanTitlesEditor,
  usePlanTitlesEditor,
} from "@/components/schedule/plan-titles-editor";
import { ScheduleViewTab } from "@/components/schedule/schedule-view-tab";
import { TimesTab } from "@/components/schedule/times-tab";
import { SidebarNavIcon } from "@/components/sidebar-nav-icon";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  HoverLabel,
} from "@/components/ui/hover-card";
import { ResponsivePopoverTrigger } from "@/components/ui/responsive-popover";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useDashboardController } from "@/hooks/use-dashboard-controller";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePagePrefetch, usePrefetchPage } from "@/hooks/use-page-prefetch";
import { usePageTitle } from "@/hooks/use-page-title";
import { useCanEditPlans } from "@/hooks/use-planning-center-access";
import { createAdjacentPlansQueryOptions } from "@/hooks/use-plans";
import { toPlanDateKey } from "@/hooks/use-position-candidates";
import { useRosterConflicts } from "@/hooks/use-roster-conflicts";
import { useSendHeldRemovals } from "@/hooks/use-send-held-removals";
import { NEXT_PLAN_HOTKEY, PREVIOUS_PLAN_HOTKEY } from "@/lib/app-hotkeys";
import { getPlanViewLabel } from "@/lib/app-routes";
import { currentDate } from "@/lib/clock";
import { buildPlanSubtitle, formatHeaderPlanDate } from "@/lib/plan-heading";
import { listedPlansOn, planTarget } from "@/lib/plan-neighbors";
import type { PlanDirection, PlanNeighbors } from "@/lib/plan-neighbors";
import { queryKeys } from "@/lib/query-keys";
import type { DashboardView } from "@/lib/schedule-navigation";

const briefHeadingOf = (
  serviceType: ServiceType | null,
  plan: Plan | null,
  orgTimeZone: string
): BriefHeading | null => {
  if (serviceType === null || plan === null) {
    return null;
  }
  const serviceTypeName = serviceType.name;
  const subtitle = buildPlanSubtitle(
    serviceTypeName,
    plan.title,
    plan.seriesTitle
  );
  const date = formatHeaderPlanDate(plan.sortDate, orgTimeZone);
  return subtitle === null
    ? { title: serviceTypeName, detail: date }
    : { title: subtitle, detail: `${serviceTypeName} · ${date}` };
};

/** Leads with the date, so two plans open in two tabs can be told apart. */
const planTitleOf = (
  serviceType: ServiceType | null,
  plan: Plan | null,
  view: DashboardView,
  orgTimeZone: string
): string | null =>
  serviceType === null || plan === null
    ? null
    : [
        formatHeaderPlanDate(plan.sortDate, orgTimeZone),
        getPlanViewLabel(view),
        serviceType.name,
      ].join(" · ");

/** The position open beside the lineup, which stepping to another plan keeps open. */
const openSlotOf = (
  view: DashboardView,
  teamId: string | null,
  positionId: string | null
): PlanNeighbors["slot"] =>
  view === "assign" && teamId !== null && positionId !== null
    ? { teamId, positionId }
    : {};

const handleScheduleError = (message: string) => {
  toast.error(message);
};

/** A plan that can't be shown. Phones keep Back, the menu, and the views to leave by. */
const PlanMessage = ({ children }: { children: ReactNode }) => (
  <PageShell layout="fill">
    <MobileHeader className="-mx-4" subbar={<MobilePlanViewTabs />}>
      <MobilePlanBack onBack={null} />
      <span className="text-lg font-semibold tracking-tight">Plan</span>
    </MobileHeader>
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      {children}
    </div>
  </PageShell>
);

const WorkspaceUnavailable = () => (
  <PlanMessage>
    <NotFoundMessage title="Plan not found" action={<BackToServices />} />
  </PlanMessage>
);

const PlanningCenterLink = ({ href }: { href: string }) => (
  <HoverLabel
    label="Open in Planning Center"
    side="bottom"
    align="end"
    sideOffset={8}
    trigger={
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label="Open in Planning Center"
        data-tour="open-in-planning-center"
        className={buttonVariants({
          variant: "outline",
          size: "icon-sm",
          className: "shrink-0",
        })}
      />
    }
  >
    <PlanningCenterServicesIcon className="size-4" />
  </HoverLabel>
);

/** On the day of the plan, the way into the full-screen view that follows the service. */
const FollowLiveLink = ({
  serviceTypeId,
  planId,
  sortDate,
}: {
  serviceTypeId: string;
  planId: string;
  sortDate: Date | string | undefined;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const isToday =
    sortDate !== undefined &&
    sortDate !== "" &&
    orgCalendarDaysBetween(currentDate(), new Date(sortDate), orgTimeZone) ===
      0;
  return isToday ? (
    <Link
      to="/services/$serviceTypeId/plans/$planId/live"
      params={{ serviceTypeId, planId }}
      aria-label="Follow live"
      className={buttonVariants({
        size: "sm",
        className: "shrink-0 max-md:size-9 max-md:rounded-full max-md:px-0",
      })}
    >
      <Radio className="size-4 md:hidden" aria-hidden />
      <span className="max-md:hidden">Live</span>
    </Link>
  ) : null;
};

/** One page for someone stepping in to lead: the order, the team, and the times. */
const BriefLink = ({
  serviceTypeId,
  planId,
  view,
}: Pick<PlanNeighbors, "serviceTypeId" | "planId" | "view">) => {
  const active = view === "brief";
  return (
    <Link
      to="/services/$serviceTypeId/plans/$planId/$view"
      params={{ serviceTypeId, planId, view: "brief" }}
      aria-label="Brief"
      aria-current={active ? "page" : undefined}
      className={buttonVariants({
        variant: active ? "secondary" : "outline",
        size: "sm",
        className: "shrink-0 max-md:size-9 max-md:rounded-full max-md:px-0",
      })}
    >
      <SidebarNavIcon icon={planViewIcons.brief} className="size-4" />
      <span className="max-md:hidden">Brief</span>
    </Link>
  );
};

const PLAN_STEP_LABELS = {
  previous: "Previous plan",
  next: "Next plan",
} as const;

/**
 * Steps to the plan before or after this one on the same view. Listed neighbors are
 * links; past the loaded list, one lookup finds the neighbor when someone asks for it.
 */
const usePlanStepper = (neighbors: PlanNeighbors) => {
  const { serviceTypeId, planId, view } = neighbors;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [ends, setEnds] = useState<ReadonlySet<string>>(() => new Set());
  const [pending, setPending] = useState<PlanDirection | null>(null);
  const endKey = (direction: PlanDirection) => `${planId}:${direction}`;

  // A plan in hand already has its header details, so its page needn't fetch them.
  const seedPlanDetails = (plan: Plan) => {
    queryClient.setQueryData(
      queryKeys.planDetails(serviceTypeId, plan.id),
      plan
    );
  };

  const openPlan = (plan: Plan) => {
    seedPlanDetails(plan);
    void navigate({
      to: "/services/$serviceTypeId/plans/$planId/$view",
      params: { serviceTypeId, planId: plan.id, view },
      search: neighbors.slot,
    });
  };

  // Someone stepping through plans keeps going the same way, so the one after loads early.
  const [lastStep, setLastStep] = useState<PlanDirection | null>(null);
  const following =
    lastStep === null ? undefined : listedPlansOn(neighbors, lastStep)[0];
  usePrefetchPage(
    following === undefined ? null : planTarget(serviceTypeId, following)
  );

  const step = async (direction: PlanDirection) => {
    setLastStep(direction);
    const [nearest] = listedPlansOn(neighbors, direction);
    if (nearest !== undefined) {
      openPlan(nearest);
      return;
    }
    if (ends.has(endKey(direction)) || pending !== null) {
      return;
    }
    setPending(direction);
    let plans: Plan[];
    try {
      plans = await queryClient.query(
        createAdjacentPlansQueryOptions(serviceTypeId, planId, direction)
      );
    } catch {
      setPending(null);
      toast.error("Couldn’t load that plan.");
      return;
    }
    setPending(null);
    const [plan] = plans;
    if (plan === undefined) {
      setEnds((current) => new Set(current).add(endKey(direction)));
      toast(`No ${direction === "previous" ? "earlier" : "later"} plan`);
      return;
    }
    openPlan(plan);
  };

  const onRequest = (direction: PlanDirection) => () => {
    void step(direction);
  };
  useHotkey(PREVIOUS_PLAN_HOTKEY, onRequest("previous"), {
    ignoreInputs: true,
  });
  useHotkey(NEXT_PLAN_HOTKEY, onRequest("next"), { ignoreInputs: true });

  return {
    isEnd: (direction: PlanDirection) => ends.has(endKey(direction)),
    pending,
    onRequest,
    seedPlanDetails,
    /** The step button is a link; its navigation happens on its own. */
    onOpenListed: (direction: PlanDirection, plan: Plan) => {
      setLastStep(direction);
      seedPlanDetails(plan);
    },
  };
};

type PlanStepper = ReturnType<typeof usePlanStepper>;

/** Clicking steps one plan; hovering or right-clicking lists the next few on that side. */
const PlanStepButton = ({
  direction,
  neighbors,
  stepper,
}: {
  direction: PlanDirection;
  neighbors: PlanNeighbors;
  stepper: PlanStepper;
}) => {
  const [open, setOpen] = useState(false);
  const { getIntentProps } = usePagePrefetch();
  const orgTimeZone = useOrganizationTimeZone();
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  const label = PLAN_STEP_LABELS[direction];
  const [nearest] = listedPlansOn(neighbors, direction);
  const isEnd = stepper.isEnd(direction);
  const trigger =
    nearest === undefined ? (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={isEnd || stepper.pending !== null}
        aria-busy={stepper.pending === direction}
        aria-label={isEnd ? `No ${label.toLowerCase()}` : label}
        onClick={stepper.onRequest(direction)}
      />
    ) : (
      <Link
        to="/services/$serviceTypeId/plans/$planId/$view"
        params={{
          serviceTypeId: neighbors.serviceTypeId,
          planId: nearest.id,
          view: neighbors.view,
        }}
        search={neighbors.slot}
        aria-label={`${label}, ${formatHeaderPlanDate(nearest.sortDate, orgTimeZone)}`}
        className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        {...getIntentProps(planTarget(neighbors.serviceTypeId, nearest))}
        onClick={() => {
          stepper.onOpenListed(direction, nearest);
        }}
      />
    );

  return (
    <HoverCard open={open} onOpenChange={setOpen}>
      <HoverCardTrigger
        render={trigger}
        onContextMenu={(event) => {
          event.preventDefault();
          setOpen(true);
        }}
      >
        {stepper.pending === direction ? (
          <Spinner />
        ) : (
          <Icon className="size-4" />
        )}
      </HoverCardTrigger>
      <HoverCardContent
        variant="panel"
        side="bottom"
        align="start"
        sideOffset={8}
        className="w-64"
      >
        {/* Rows bring their own padding, so the list reaches into the panel's. */}
        <div className="-m-1.5">
          <PlanNeighborList
            direction={direction}
            neighbors={neighbors}
            open={open}
            onOpenPlan={(plan) => {
              stepper.seedPlanDetails(plan);
              setOpen(false);
            }}
          />
        </div>
      </HoverCardContent>
    </HoverCard>
  );
};

/** Names the plan, beside its title. */
const EditTitleButton = ({
  serviceTypeId,
  plan,
}: {
  serviceTypeId: string;
  plan: Plan;
}) => {
  const editor = usePlanTitlesEditor(serviceTypeId, plan);
  return (
    <PlanTitlesEditor editor={editor}>
      <HoverLabel
        label="Edit title"
        side="bottom"
        sideOffset={8}
        trigger={
          <ResponsivePopoverTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Edit title"
              />
            }
          />
        }
      >
        <Pencil className="size-3.5" />
      </HoverLabel>
    </PlanTitlesEditor>
  );
};

const DashboardPlanHeader = ({
  serviceTypeName,
  plan,
  canEditTitle,
  onBack,
  neighbors,
  stepper,
}: {
  serviceTypeName: string;
  plan: Plan;
  canEditTitle: boolean;
  onBack: (() => void) | null;
  neighbors: PlanNeighbors;
  stepper: PlanStepper;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const { sortDate, planningCenterUrl } = plan;
  const planSubtitle = buildPlanSubtitle(
    serviceTypeName,
    plan.title,
    plan.seriesTitle
  );
  // Letters average over 0.4em, so a short title is never given more room than it fills.
  const titleRoom: CSSProperties & { "--title-room": string } = {
    "--title-room": `min(${(planSubtitle ?? "").length * 0.4}em, 9em)`,
  };
  const planDate = formatHeaderPlanDate(sortDate, orgTimeZone);
  return (
    <>
      <MobileHeader className="-mx-4" subbar={<MobilePlanViewTabs />}>
        <MobilePlanBack onBack={onBack} />
        {/* The title lines up with the page; only its press color reaches past it. */}
        <h1 className="-mx-1.5 min-w-0 flex-1">
          <PlanSwitcher
            key={plan.id}
            neighbors={neighbors}
            plan={plan}
            subtitle={planSubtitle}
            canEditTitle={canEditTitle}
            onOpenPlan={(direction, nextPlan) => {
              stepper.onOpenListed(direction, nextPlan);
            }}
          />
        </h1>
        <FollowLiveLink
          serviceTypeId={neighbors.serviceTypeId}
          planId={neighbors.planId}
          sortDate={sortDate}
        />
        <BriefLink {...neighbors} />
      </MobileHeader>
      <header className="mb-1 shrink-0 max-md:hidden">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1.5">
            {/*
             * The plan's title gives way first, down to a few words, then the service type.
             * The date always shows, below them when narrow, where the title follows it.
             */}
            <h1 className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline text-xl leading-tight font-semibold tracking-tight @4xl:flex @4xl:text-2xl">
              <Link
                to="/services/$serviceTypeId"
                params={{ serviceTypeId: neighbors.serviceTypeId }}
                activeOptions={{ exact: true }}
                className="truncate underline-offset-4 hover:underline @max-4xl:col-span-2"
              >
                {serviceTypeName}
              </Link>
              {isNonEmptyString(planSubtitle) ? (
                <span
                  className="text-muted-foreground truncate font-normal @max-4xl:order-last @max-4xl:text-sm @max-4xl:tracking-normal @4xl:min-w-(--title-room) @4xl:shrink-[100000]"
                  style={titleRoom}
                >
                  {"\u00A0/ "}
                  {planSubtitle}
                </span>
              ) : null}
              <span className="text-muted-foreground shrink-0 text-sm font-normal tracking-normal whitespace-pre tabular-nums @4xl:text-2xl @4xl:font-light @4xl:tracking-tight">
                <span aria-hidden className="hidden @4xl:inline">
                  {" / "}
                </span>
                {planDate}
              </span>
            </h1>
            {canEditTitle ? (
              <EditTitleButton
                key={plan.id}
                serviceTypeId={neighbors.serviceTypeId}
                plan={plan}
              />
            ) : null}
            <div
              data-tour="plan-stepper"
              className="flex shrink-0 items-center"
            >
              <PlanStepButton
                direction="previous"
                neighbors={neighbors}
                stepper={stepper}
              />
              <PlanStepButton
                direction="next"
                neighbors={neighbors}
                stepper={stepper}
              />
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <FollowLiveLink
              serviceTypeId={neighbors.serviceTypeId}
              planId={neighbors.planId}
              sortDate={sortDate}
            />
            <BriefLink {...neighbors} />
            {isNonEmptyString(planningCenterUrl) ? (
              <PlanningCenterLink href={planningCenterUrl} />
            ) : null}
          </div>
        </div>
      </header>
    </>
  );
};

type DashboardController = ReturnType<typeof useDashboardController>;

const DashboardPlanHeaderSlot = ({
  serviceType,
  plan,
  onBack,
  neighbors,
}: {
  serviceType: DashboardController["selectedServiceType"];
  plan: DashboardController["selectedPlan"];
  onBack: (() => void) | null;
  neighbors: PlanNeighbors;
}) => {
  const stepper = usePlanStepper(neighbors);
  const canEditTitle = useCanEditPlans(neighbors.serviceTypeId);
  if (!serviceType || !plan) {
    return <PlanHeaderFallback />;
  }
  return (
    <DashboardPlanHeader
      serviceTypeName={serviceType.name}
      plan={plan}
      canEditTitle={canEditTitle}
      onBack={onBack}
      neighbors={neighbors}
      stepper={stepper}
    />
  );
};

export const DashboardPage = ({
  serviceTypeId,
  planId,
  view,
}: {
  serviceTypeId: string;
  planId: string;
  view: DashboardView;
}) => {
  useSendHeldRemovals();
  const {
    workspaceUnavailable,
    workspaceFailure,
    hasPlanUrlSelection,
    hasSelectedPlanMetadata,
    selectedServiceType,
    selectedPlan,
    previousPlans,
    nextPlans,
    activeView,
    teamPositionsQuery,
    planTimesQuery,
    teamPositionsLoading,
    teamPositionGroups,
    collapsedTeams,
    selectedTeam,
    selectedPosition,
    selectedPositionUsesRoster,
    candidateList,
    routeServiceTypeId,
    routePlanId,
    toggleTeamCollapsed,
    handleSlotSelect,
    handleSlotClear,
    getSlotIntentProps,
    handleAddPosition,
    planTimes,
  } = useDashboardController({ serviceTypeId, planId, view });
  const orgTimeZone = useOrganizationTimeZone();
  usePageTitle(
    planTitleOf(selectedServiceType, selectedPlan, view, orgTimeZone)
  );
  const planReferenceDate = selectedPlan?.sortDate ?? null;
  const conflicts = useRosterConflicts({
    view: activeView,
    serviceTypeId: routeServiceTypeId,
    planId: routePlanId,
    dateKey: toPlanDateKey(planReferenceDate),
    groups: teamPositionGroups,
    timesQuery: planTimesQuery,
  });
  if (workspaceFailure !== null) {
    return (
      <PlanMessage>
        <LoadErrorPage
          title="Couldn’t load this plan"
          error={workspaceFailure.error}
          retrying={workspaceFailure.isRetrying}
          onRetry={workspaceFailure.handleRetry}
        />
      </PlanMessage>
    );
  }
  if (workspaceUnavailable) {
    return <WorkspaceUnavailable />;
  }

  const briefHeading = briefHeadingOf(
    selectedServiceType,
    selectedPlan,
    orgTimeZone
  );

  const lineupPlan = {
    groups: teamPositionGroups,
    serviceTypeId: routeServiceTypeId,
    planId: routePlanId,
    dateKey: toPlanDateKey(planReferenceDate),
  };
  const fillLineup = (
    <div key={routePlanId} className="flex flex-wrap gap-2 empty:hidden">
      <FillLineupButton {...lineupPlan} />
      <EarlierTeamButton {...lineupPlan} />
    </div>
  );

  return (
    <PageShell layout="fill">
      <DashboardPlanHeaderSlot
        serviceType={hasSelectedPlanMetadata ? selectedServiceType : null}
        plan={hasSelectedPlanMetadata ? selectedPlan : null}
        onBack={
          activeView === "assign" && isNonEmptyString(selectedPosition)
            ? handleSlotClear
            : null
        }
        neighbors={{
          serviceTypeId: routeServiceTypeId,
          serviceTypeName: selectedServiceType?.name ?? "",
          planId: routePlanId,
          view: activeView,
          slot: openSlotOf(activeView, selectedTeam, selectedPosition),
          previousPlans,
          nextPlans,
        }}
      />

      {hasPlanUrlSelection ? (
        <PlanAccessNotice
          serviceTypeId={routeServiceTypeId}
          view={activeView}
        />
      ) : null}

      {hasPlanUrlSelection ? (
        <Tabs value={activeView} className="flex min-h-0 flex-1 flex-col">
          <TabsContent
            value="overview"
            className="mt-0 flex min-h-0 flex-1 flex-col"
          >
            <PlanOverviewTab
              serviceTypeId={routeServiceTypeId}
              planId={routePlanId}
              selectedPlan={selectedPlan}
              teamPositionsQuery={teamPositionsQuery}
              teamPositionGroups={teamPositionGroups}
              planTimesQuery={planTimesQuery}
              conflicts={conflicts}
              getSlotIntentProps={getSlotIntentProps}
            />
          </TabsContent>

          <TabsContent
            value="assign"
            className="mt-0 flex min-h-0 flex-1 flex-col"
          >
            <QueryDataBoundary
              query={teamPositionsQuery}
              title="Couldn’t load people"
              className="min-h-0 flex-1"
            >
              <ScheduleViewTab
                rosterAction={fillLineup}
                teamPositionsLoading={teamPositionsLoading}
                teamPositionGroups={teamPositionGroups}
                collapsedTeams={collapsedTeams}
                selectedTeam={selectedTeam}
                selectedPosition={selectedPosition}
                candidateList={
                  selectedPositionUsesRoster ? candidateList : null
                }
                selectedServiceTypeId={routeServiceTypeId}
                selectedPlanId={routePlanId}
                planReferenceDate={planReferenceDate}
                onToggleTeam={toggleTeamCollapsed}
                onSelectSlot={handleSlotSelect}
                onClearSlot={handleSlotClear}
                getSlotIntentProps={getSlotIntentProps}
                onAddPosition={handleAddPosition}
                onScheduleError={handleScheduleError}
              />
            </QueryDataBoundary>
          </TabsContent>

          <TabsContent
            value="lineup"
            className="mt-0 flex min-h-0 flex-1 flex-col"
          >
            <QueryDataBoundary
              query={teamPositionsQuery}
              title="Couldn’t load people"
              className="min-h-0 flex-1"
            >
              <LineupPeople
                plan={{ serviceTypeId, planId }}
                groups={teamPositionGroups}
                isLoading={teamPositionsLoading}
                conflicts={conflicts}
              >
                <LineupTab
                  action={fillLineup}
                  groups={teamPositionGroups ?? []}
                  isLoading={teamPositionsLoading}
                  serviceTypeId={routeServiceTypeId}
                  planId={routePlanId}
                  seriesId={selectedPlan?.seriesId ?? null}
                  dateKey={toPlanDateKey(planReferenceDate)}
                  planTimes={planTimes ?? []}
                  conflicts={conflicts.byPersonId}
                  collapsedTeams={collapsedTeams}
                  onToggleTeam={toggleTeamCollapsed}
                  onSelectPosition={handleSlotSelect}
                  getSlotIntentProps={getSlotIntentProps}
                  onAddPosition={handleAddPosition}
                />
              </LineupPeople>
            </QueryDataBoundary>
          </TabsContent>

          <TabsContent
            value="plan"
            className="mt-0 flex min-h-0 flex-1 flex-col"
          >
            <PlanTab
              serviceTypeId={routeServiceTypeId}
              planId={routePlanId}
              planDate={planReferenceDate}
              teamPositionsQuery={teamPositionsQuery}
            />
          </TabsContent>

          <TabsContent
            value="times"
            className="mt-0 flex min-h-0 flex-1 flex-col"
          >
            <TimesTab
              serviceTypeId={routeServiceTypeId}
              planId={routePlanId}
              seriesId={selectedPlan?.seriesId ?? null}
            />
          </TabsContent>

          <TabsContent
            value="practice"
            className="mt-0 flex min-h-0 flex-1 flex-col"
          >
            <PracticeTab
              serviceTypeId={routeServiceTypeId}
              planId={routePlanId}
            />
          </TabsContent>

          <TabsContent
            value="brief"
            className="mt-0 flex min-h-0 flex-1 flex-col"
          >
            <PlanBriefTab
              planDate={planReferenceDate}
              serviceTypeId={routeServiceTypeId}
              planId={routePlanId}
              heading={briefHeading}
              teamPositionsQuery={{
                data: teamPositionGroups,
                error: teamPositionsQuery.error,
                isFetching: teamPositionsQuery.isFetching,
                refetch: teamPositionsQuery.refetch,
              }}
              planTimesQuery={planTimesQuery}
            />
          </TabsContent>
        </Tabs>
      ) : (
        <div className="text-muted-foreground flex flex-1 items-center justify-center gap-2 text-sm">
          <span>No plan selected · use Services to choose one.</span>
        </div>
      )}
    </PageShell>
  );
};
