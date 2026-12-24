import type { Plan } from "@pcobooster/contracts/http/catalog";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type {
  PlanOrder,
  PlanSchedule,
  PlanStaffing,
  ReadinessCheck,
  PlanView,
} from "@pcobooster/planning-center-models/plan-overview";
import {
  buildReadinessChecks,
  formatDuration,
  formatTimeOfDay,
  summarizeOrder,
  summarizeStaffing,
  summarizeTimes,
} from "@pcobooster/planning-center-models/plan-overview";
import type { SlotRef } from "@pcobooster/planning-center-models/scheduling-notifications";
import type {
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  ExternalLink,
  ListMusic,
  UserPlus,
  Users,
} from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import { PageScrollArea } from "@/components/page-shell";
import { QueryDataBoundary } from "@/components/query-data-boundary";
import type { ReadQueryState } from "@/components/query-data-boundary";
import { PlanFilesBrowser } from "@/components/schedule/plan-files-browser";
import { TeamPickerIcon } from "@/components/schedule/position-picker-icon";
import { SongLink } from "@/components/songs/song-link";
import { buttonVariants } from "@/components/ui/button-variants";
import { Item, ItemContent, ItemTitle } from "@/components/ui/item";
import {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeading,
} from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanItems } from "@/hooks/use-plan-items";
import { getPlanViewLabel } from "@/lib/app-routes";
import { queryKeys } from "@/lib/query-keys";
import { planSlotLink } from "@/lib/schedule-navigation";
import { cn } from "@/lib/utils";

export interface PlanRef {
  serviceTypeId: string;
  planId: string;
}

const viewLink = (plan: PlanRef, view: PlanView) =>
  planSlotLink({ ...plan, view, teamId: null, positionId: null });

const OpenViewLink = ({ plan, view }: { plan: PlanRef; view: PlanView }) => (
  <Link
    {...viewLink(plan, view)}
    className={buttonVariants({ variant: "ghost", size: "sm" })}
  >
    {getPlanViewLabel(view)}
    <ChevronRight className="size-4" aria-hidden data-icon="inline-end" />
  </Link>
);

const RowsSkeleton = ({ rows }: { rows: number }) =>
  Array.from({ length: rows }, (_, index) => (
    <li key={index} className="flex min-h-11 items-center px-3.5">
      <Skeleton variant="text" className="h-3.5 w-40 max-w-full" />
    </li>
  ));

const SummarySkeleton = () => (
  <Skeleton variant="text" className="h-3.5 w-28" />
);

const EmptyRow = ({ children }: { children: ReactNode }) => (
  <li className="text-muted-foreground px-3.5 py-3 text-sm">{children}</li>
);

const describeReadiness = (checks: readonly ReadinessCheck[]): string => {
  const todo = checks.filter((check) => check.state === "todo").length;
  if (todo === 0) {
    return "Ready";
  }
  return todo === 1 ? "1 thing left to do" : `${todo} things left to do`;
};

/**
 * Planning Center's public API cannot send scheduling emails, so the notifications check hands
 * off to the plan there and rereads the roster when the scheduler comes back to this tab.
 */
const useRecheckRosterOnReturn = (
  plan: PlanRef & { seriesId: string | null }
) => {
  const queryClient = useQueryClient();
  const [armed, setArmed] = useState(false);
  const onReturn = useEffectEvent(() => {
    if (armed && document.visibilityState === "visible") {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.teamPositions(
          plan.serviceTypeId,
          plan.planId,
          plan.seriesId
        ),
        exact: true,
      });
    }
  });
  useEffect(() => {
    const handleReturn = () => {
      onReturn();
    };
    document.addEventListener("visibilitychange", handleReturn);
    window.addEventListener("focus", handleReturn);
    return () => {
      document.removeEventListener("visibilitychange", handleReturn);
      window.removeEventListener("focus", handleReturn);
    };
  }, []);
  return () => {
    setArmed(true);
  };
};

const ReadinessCheckIcon = ({ state }: { state: ReadinessCheck["state"] }) =>
  state === "done" ? (
    <CircleCheck
      className="text-status-confirmed size-4 shrink-0"
      aria-hidden
    />
  ) : (
    <CircleAlert
      className="text-status-scheduled size-4 shrink-0"
      aria-hidden
    />
  );

const ReadinessCheckTitle = ({ check }: { check: ReadinessCheck }) => (
  <ItemContent className="min-w-0">
    <ItemTitle className="min-w-0">
      <span className={cn(check.state === "done" && "text-muted-foreground")}>
        {check.label}
      </span>
    </ItemTitle>
  </ItemContent>
);

const ReadinessCheckItem = ({
  plan,
  check,
  planningCenterUrl,
  onOpenPlanningCenter,
}: {
  plan: PlanRef;
  check: ReadinessCheck;
  planningCenterUrl: string | null;
  onOpenPlanningCenter: () => void;
}) => {
  if (check.id === "notifications" && isNonEmptyString(planningCenterUrl)) {
    return (
      <Item
        size="flush"
        render={
          <a
            href={planningCenterUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${check.label}. Send scheduling emails in Planning Center`}
            onClick={onOpenPlanningCenter}
          />
        }
      >
        <ReadinessCheckIcon state={check.state} />
        <ReadinessCheckTitle check={check} />
        <ExternalLink
          className="text-muted-foreground size-4 shrink-0"
          aria-hidden
        />
      </Item>
    );
  }
  return (
    <Item
      size="flush"
      render={<Link {...viewLink(plan, check.view)} />}
      aria-label={`${check.label}. Open ${getPlanViewLabel(check.view)}`}
    >
      <ReadinessCheckIcon state={check.state} />
      <ReadinessCheckTitle check={check} />
      <ChevronRight
        className="text-muted-foreground size-4 shrink-0"
        aria-hidden
      />
    </Item>
  );
};

const renderReadinessDescription = (
  checks: readonly ReadinessCheck[],
  isLoading: boolean,
  incomplete: boolean
): ReactNode => {
  if (incomplete) {
    return "Couldn't check everything";
  }
  if (checks.length === 0 && isLoading) {
    return <SummarySkeleton />;
  }
  return describeReadiness(checks);
};

const ReadinessCard = ({
  plan,
  checks,
  isLoading,
  incomplete,
  planningCenterUrl,
  onOpenPlanningCenter,
}: {
  plan: PlanRef;
  checks: ReadinessCheck[];
  isLoading: boolean;
  incomplete: boolean;
  planningCenterUrl: string | null;
  onOpenPlanningCenter: () => void;
}) => (
  <Panel className="md:col-span-2">
    <PanelHeading
      icon={<CircleCheck />}
      title="Readiness"
      summary={renderReadinessDescription(checks, isLoading, incomplete)}
    />
    <PanelBody>
      <PanelCells className="sm:grid-cols-2 xl:grid-cols-3">
        {checks.map((check) => (
          <li key={check.id} className="flex min-w-0">
            <ReadinessCheckItem
              plan={plan}
              check={check}
              planningCenterUrl={planningCenterUrl}
              onOpenPlanningCenter={onOpenPlanningCenter}
            />
          </li>
        ))}
        {isLoading ? <RowsSkeleton rows={3} /> : null}
      </PanelCells>
    </PanelBody>
  </Panel>
);

const share = (count: number, total: number) =>
  total === 0 ? "0%" : `${(count / total) * 100}%`;

type FilledBarStyle = CSSProperties & {
  "--confirmed-share": string;
  "--pending-share": string;
};

/** Confirmed, then pending, over an empty track for open slots. */
const FilledBar = ({
  confirmed,
  pending,
  total,
  className,
}: {
  confirmed: number;
  pending: number;
  total: number;
  className?: string;
}) => {
  const style: FilledBarStyle = {
    "--confirmed-share": share(confirmed, total),
    "--pending-share": share(pending, total),
  };
  return (
    <span
      aria-hidden
      className={cn("bg-muted flex overflow-hidden rounded-full", className)}
      style={style}
    >
      <span className="bg-status-confirmed h-full w-(--confirmed-share)" />
      <span className="bg-status-scheduled h-full w-(--pending-share)" />
    </span>
  );
};

const StaffingBar = ({ staffing }: { staffing: PlanStaffing }) => (
  <li className="flex flex-col gap-2.5 px-3.5 py-3.5">
    <FilledBar
      confirmed={staffing.confirmed}
      pending={staffing.pending}
      total={staffing.total}
      className="h-2"
    />
    <p className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums">
      <span className="flex items-center gap-1.5">
        <span className="bg-status-confirmed size-2 rounded-full" />
        {staffing.confirmed} confirmed
      </span>
      <span className="flex items-center gap-1.5">
        <span className="bg-status-scheduled size-2 rounded-full" />
        {staffing.pending} pending
      </span>
      <span className="flex items-center gap-1.5">
        <span className="bg-muted-foreground/30 size-2 rounded-full" />
        {staffing.open} open
      </span>
    </p>
  </li>
);

/** A position still open on this plan, one tap from filling it. */
const OpenPositionRow = ({
  plan,
  position,
  getSlotIntentProps,
}: {
  plan: PlanRef;
  position: PlanStaffing["openPositions"][number];
  getSlotIntentProps: GetIntentPrefetchProps<SlotRef>;
}) => {
  const slot: SlotRef = {
    teamId: position.teamId,
    teamName: position.teamName,
    positionId: position.positionId,
    positionName: position.positionName,
    source: position.source,
  };
  return (
    <Item
      size="flush"
      render={
        <Link
          {...planSlotLink({
            ...plan,
            view: "assign",
            teamId: position.teamId,
            positionId: position.positionId,
          })}
        />
      }
      aria-label={`Assign ${position.positionName} on ${position.teamName}`}
      {...getSlotIntentProps(slot)}
    >
      <span
        aria-hidden
        className="border-status-declined/50 text-status-declined flex size-6 shrink-0 items-center justify-center rounded-full border border-dashed"
      >
        <UserPlus className="size-3" />
      </span>
      <span className="min-w-0 flex-1 truncate font-medium">
        {position.positionName}
        <span className="text-muted-foreground font-normal">
          {" "}
          · {position.teamName}
        </span>
      </span>
      <span className="text-status-declined font-medium tabular-nums">
        {position.openCount > 1 ? `${position.openCount} open` : "Open"}
      </span>
    </Item>
  );
};

const PeopleCard = ({
  plan,
  staffing,
  getSlotIntentProps,
}: {
  plan: PlanRef;
  staffing: PlanStaffing | null;
  getSlotIntentProps: GetIntentPrefetchProps<SlotRef>;
}) => (
  <Panel className="self-start md:row-span-2">
    <PanelHeading
      icon={<Users />}
      title="People"
      summary={
        staffing === null ? (
          <SummarySkeleton />
        ) : (
          `${staffing.confirmed + staffing.pending} of ${staffing.total} filled`
        )
      }
      action={<OpenViewLink plan={plan} view="lineup" />}
    />
    <PanelBody render={<ul />}>
      {staffing === null ? (
        <RowsSkeleton rows={6} />
      ) : (
        <>
          <StaffingBar staffing={staffing} />
          {staffing.openPositions.map((position) => (
            <li key={`${position.teamId}:${position.positionId}`}>
              <OpenPositionRow
                plan={plan}
                position={position}
                getSlotIntentProps={getSlotIntentProps}
              />
            </li>
          ))}
          {staffing.teams.map((team) => {
            const filled = team.confirmed + team.pending;
            const total = filled + team.open;
            return (
              <li
                key={team.teamId}
                className="flex min-h-11 items-center gap-3 px-3.5"
              >
                <span className="text-muted-foreground flex size-6 shrink-0 items-center justify-center">
                  <TeamPickerIcon teamName={team.teamName} />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {team.teamName}
                </span>
                <FilledBar
                  confirmed={team.confirmed}
                  pending={team.pending}
                  total={total}
                  className="h-1.5 w-24 shrink-0 lg:w-36"
                />
                <span className="text-muted-foreground w-9 text-right text-sm tabular-nums">
                  {filled}/{total}
                </span>
              </li>
            );
          })}
          {staffing.teams.length === 0 ? (
            <EmptyRow>No positions requested yet.</EmptyRow>
          ) : null}
        </>
      )}
    </PanelBody>
  </Panel>
);

const describeOrder = (order: PlanOrder): string => {
  const length = formatDuration(order.serviceLength);
  const songs =
    order.songs.length === 1 ? "1 song" : `${order.songs.length} songs`;
  return length === null ? songs : `${songs} · ${length} service`;
};

const SongsCard = ({
  plan,
  order,
}: {
  plan: PlanRef;
  order: PlanOrder | null;
}) => (
  <Panel>
    <PanelHeading
      icon={<ListMusic />}
      title="Songs"
      summary={order === null ? <SummarySkeleton /> : describeOrder(order)}
      action={<OpenViewLink plan={plan} view="plan" />}
    />
    <PanelBody render={<ol />}>
      {order === null ? <RowsSkeleton rows={3} /> : null}
      {order?.songs.length === 0 ? (
        <EmptyRow>No songs in the order of service yet.</EmptyRow>
      ) : null}
      {order?.songs.map((song, index) => (
        <li
          key={song.id}
          className="flex min-h-11 items-center gap-3 px-3.5 text-sm"
        >
          <span className="text-muted-foreground w-4 shrink-0 text-center tabular-nums">
            {index + 1}
          </span>
          <span className="min-w-0 flex-1 truncate font-medium">
            {song.songId === null ? (
              song.title
            ) : (
              <SongLink songId={song.songId} arrangementId={song.arrangementId}>
                {song.title}
              </SongLink>
            )}
          </span>
          {song.keyLabel === null ? (
            <span className="text-status-scheduled">No key</span>
          ) : (
            <span className="w-10 text-right font-semibold">
              {song.keyLabel}
            </span>
          )}
        </li>
      ))}
    </PanelBody>
  </Panel>
);

const timeTypeLabel: Record<PlanTime["timeType"], string> = {
  service: "Service",
  rehearsal: "Rehearsal",
  other: "Other",
};

const TimesCard = ({
  plan,
  schedule,
}: {
  plan: PlanRef;
  schedule: PlanSchedule | null;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  return (
    <Panel>
      <PanelHeading
        icon={<Clock3 />}
        title="Times"
        action={<OpenViewLink plan={plan} view="times" />}
      />
      <PanelBody render={<ul />}>
        {schedule === null ? <RowsSkeleton rows={2} /> : null}
        {schedule?.times.length === 0 ? (
          <EmptyRow>No times on this plan yet.</EmptyRow>
        ) : null}
        {schedule?.times.map((time) => (
          <li
            key={time.id}
            className="grid min-h-11 grid-cols-[6.5rem_5rem_minmax(0,1fr)] items-center gap-2 px-3.5 text-sm tabular-nums"
          >
            <span className="font-medium">
              {formatCalendarDateLabel(
                time.startsAt,
                orgTimeZone,
                "weekdayMonthDay"
              )}
            </span>
            <span className="text-muted-foreground">
              {formatTimeOfDay(time.startsAt, orgTimeZone)}
            </span>
            <span
              className={cn(
                "truncate text-right",
                time.timeType !== "service" && "text-muted-foreground"
              )}
            >
              {time.name.trim() === ""
                ? timeTypeLabel[time.timeType]
                : time.name}
            </span>
          </li>
        ))}
      </PanelBody>
    </Panel>
  );
};

interface PlanOverviewTabProps {
  serviceTypeId: string;
  planId: string;
  selectedPlan: Plan | null;
  teamPositionsQuery: ReadQueryState<TeamPositionGroup[]>;
  planTimesQuery: ReadQueryState<PlanTime[]>;
  getSlotIntentProps: GetIntentPrefetchProps<SlotRef>;
}

const overviewGridClassName =
  "pb-safe-4 grid grid-cols-1 items-start gap-3 pt-1 px-px sm:gap-4 md:grid-cols-2 md:pb-6";

/** A stand-in for handlers the loading overview never calls. */
const ignore = () => {
  // Nothing to prefetch or open while the plan loads.
};

const noIntent: GetIntentPrefetchProps<SlotRef> = () => ({
  onPointerEnter: ignore,
  onPointerLeave: ignore,
  onFocus: ignore,
  onBlur: ignore,
});

/** The overview's cards as they look before anything loads, for the route fallback. */
export const PlanOverviewSkeleton = ({ plan }: { plan: PlanRef }) => (
  <PageScrollArea>
    <div className={overviewGridClassName}>
      <ReadinessCard
        plan={plan}
        checks={buildReadinessChecks({
          staffing: null,
          order: null,
          schedule: null,
        })}
        isLoading
        incomplete={false}
        planningCenterUrl={null}
        onOpenPlanningCenter={ignore}
      />
      <PeopleCard plan={plan} staffing={null} getSlotIntentProps={noIntent} />
      <SongsCard plan={plan} order={null} />
      <TimesCard plan={plan} schedule={null} />
    </div>
  </PageScrollArea>
);

/** A plan's home: what's ready, what isn't, and a way into each view. */
export const PlanOverviewTab = ({
  serviceTypeId,
  planId,
  selectedPlan,
  teamPositionsQuery,
  planTimesQuery,
  getSlotIntentProps,
}: PlanOverviewTabProps) => {
  const plan: PlanRef = { serviceTypeId, planId };
  const armRosterRecheck = useRecheckRosterOnReturn({
    ...plan,
    seriesId: selectedPlan?.seriesId ?? null,
  });
  const planningCenterUrl = selectedPlan?.planningCenterUrl ?? null;
  const planItemsQuery = usePlanItems(serviceTypeId, planId);
  const { data: planItems } = planItemsQuery;
  const { data: teamPositionGroups } = teamPositionsQuery;
  const { data: planTimes } = planTimesQuery;

  const staffing =
    teamPositionGroups === undefined
      ? null
      : summarizeStaffing(teamPositionGroups);
  const order = planItems === undefined ? null : summarizeOrder(planItems);
  const schedule = planTimes === undefined ? null : summarizeTimes(planTimes);
  const checks = buildReadinessChecks({ staffing, order, schedule });
  const queries = [teamPositionsQuery, planItemsQuery, planTimesQuery];
  const isLoading = queries.some(
    (query) => query.data === undefined && query.error === null
  );
  const incomplete = queries.some((query) => query.error !== null);

  return (
    <PageScrollArea>
      <div className={overviewGridClassName}>
        <ReadinessCard
          plan={plan}
          checks={checks}
          isLoading={isLoading}
          incomplete={incomplete}
          planningCenterUrl={planningCenterUrl}
          onOpenPlanningCenter={armRosterRecheck}
        />
        <QueryDataBoundary
          query={teamPositionsQuery}
          title="Couldn't load people"
          className="md:row-span-2"
        >
          <PeopleCard
            plan={plan}
            staffing={staffing}
            getSlotIntentProps={getSlotIntentProps}
          />
        </QueryDataBoundary>
        <QueryDataBoundary query={planItemsQuery} title="Couldn't load songs">
          <SongsCard plan={plan} order={order} />
        </QueryDataBoundary>
        <QueryDataBoundary query={planTimesQuery} title="Couldn't load times">
          <TimesCard plan={plan} schedule={schedule} />
        </QueryDataBoundary>
        <PlanFilesBrowser
          key={`${serviceTypeId}:${planId}`}
          serviceTypeId={serviceTypeId}
          planId={planId}
          items={planItems ?? []}
        />
      </div>
    </PageScrollArea>
  );
};
