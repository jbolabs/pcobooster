import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type {
  PlanOrder,
  PlanSchedule,
  PlanSong,
  PlanStaffing,
  ReadinessCheck,
  PlanView,
  TeamStaffing,
} from "@pcobooster/planning-center-models/plan-overview";
import {
  buildReadinessChecks,
  formatDuration,
  formatTimeOfDay,
} from "@pcobooster/planning-center-models/plan-overview";
import type { SlotRef } from "@pcobooster/planning-center-models/scheduling-notifications";
import type { ServiceLength } from "@pcobooster/planning-center-models/service-parts";
import type {
  PlanNewcomers,
  SongNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { Link, linkOptions } from "@tanstack/react-router";
import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  ExternalLink,
  UserPlus,
} from "lucide-react";
import { Fragment, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import { PackedColumns } from "@/components/packed-columns";
import { PageScrollArea } from "@/components/page-shell";
import { TeamPickerIcon } from "@/components/schedule/position-picker-icon";
import { SeatPicker } from "@/components/schedule/seat-picker";
import { UsuallyOpenToggle } from "@/components/schedule/usually-open-toggle";
import { NewSongMark } from "@/components/songs/new-song-mark";
import { SongLink } from "@/components/songs/song-link";
import {
  NewToEverySongMark,
  SongNewcomersMark,
} from "@/components/songs/song-newcomers-mark";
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
import { usePlanControls } from "@/hooks/use-planning-center-access";
import type { RosterConflicts } from "@/hooks/use-roster-conflicts";
import { getPlanViewLabel } from "@/lib/app-routes";
import type { PeopleToCheck } from "@/lib/route-search";
import { planSlotLink } from "@/lib/schedule-navigation";
import type { PickerSeat } from "@/lib/schedule/seat-people";
import { cn } from "@/lib/utils";

export interface PlanRef {
  serviceTypeId: string;
  planId: string;
}

/** Lines about people open Lineup with only them. */
const PEOPLE_TO_CHECK: Partial<Record<ReadinessCheck["id"], PeopleToCheck>> = {
  conflicts: "conflicts",
  responses: "unanswered",
};

const checkLink = (plan: PlanRef, { id, state, view }: ReadinessCheck) => {
  const show = state === "todo" ? PEOPLE_TO_CHECK[id] : undefined;
  return linkOptions({
    to: "/services/$serviceTypeId/plans/$planId/$view",
    params: { ...plan, view },
    search: { show },
  });
};

const viewLink = (plan: PlanRef, view: PlanView) =>
  planSlotLink({ ...plan, view, teamId: null, positionId: null });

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
      render={<Link {...checkLink(plan, check)} />}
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

/** Everyone's blocked days and other plans, and the songs' files. */
type LateCheck = RosterConflicts["status"];
const NO_LATE_CHECKS: readonly LateCheck[] = [];

/** The checks a plan usually shows, so loading fills whole rows of cells. */
const READINESS_CHECK_COUNT = 3;

const renderReadinessDescription = (
  checks: readonly ReadinessCheck[],
  isLoading: boolean,
  incomplete: boolean,
  lateChecks: readonly LateCheck[]
): ReactNode => {
  if (incomplete) {
    return "Couldn’t check everything";
  }
  // "Ready" and the count wait for every check, or one early answer would call the plan ready.
  if (isLoading) {
    return <SummarySkeleton />;
  }
  // Only "Ready" also promises what the late checks look for, so only it waits for them.
  if (checks.every(({ state }) => state === "done")) {
    if (lateChecks.includes("failed")) {
      return "Couldn’t check everything";
    }
    if (lateChecks.includes("checking")) {
      return <SummarySkeleton />;
    }
  }
  return describeReadiness(checks);
};

export const ReadinessCard = ({
  plan,
  checks,
  isLoading,
  incomplete,
  lateChecks = NO_LATE_CHECKS,
  planningCenterUrl,
  onOpenPlanningCenter,
}: {
  plan: PlanRef;
  checks: ReadinessCheck[];
  isLoading: boolean;
  incomplete: boolean;
  /** How far the checks that fill in after the rest have come. */
  lateChecks?: readonly LateCheck[];
  planningCenterUrl: string | null;
  onOpenPlanningCenter: () => void;
}) => {
  const todo = checks.filter(({ state }) => state === "todo");
  return (
    <Panel>
      <PanelHeading
        title="Readiness"
        summary={renderReadinessDescription(
          checks,
          isLoading,
          incomplete,
          lateChecks
        )}
      />
      {todo.length === 0 && !isLoading ? null : (
        <PanelBody>
          <PanelCells className="sm:grid-cols-2 xl:grid-cols-3">
            {todo.map((check) => (
              // A check left alone on the last row takes the whole row.
              <li
                key={check.id}
                className="flex min-w-0 sm:max-xl:last:odd:col-span-full xl:last:nth-[3n+1]:col-span-full"
              >
                <ReadinessCheckItem
                  plan={plan}
                  check={check}
                  planningCenterUrl={planningCenterUrl}
                  onOpenPlanningCenter={onOpenPlanningCenter}
                />
              </li>
            ))}
            {isLoading ? (
              <RowsSkeleton
                rows={Math.max(1, READINESS_CHECK_COUNT - todo.length)}
              />
            ) : null}
          </PanelCells>
        </PanelBody>
      )}
    </Panel>
  );
};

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
      <span className="bg-status-confirmed-bright h-full w-(--confirmed-share)" />
      <span className="bg-status-scheduled-bright h-full w-(--pending-share)" />
    </span>
  );
};

type OpenPosition = PlanStaffing["openPositions"][number];

const slotOf = ({
  teamId,
  teamName,
  positionId,
  positionName,
  source,
}: OpenPosition): SlotRef => ({
  teamId,
  teamName,
  positionId,
  positionName,
  source,
});

/** A position usually left open. It opens the people who could fill it, or Assign. */
const OpenPositionRow = ({
  plan,
  position,
  seat,
  getSlotIntentProps,
}: {
  plan: PlanRef;
  position: OpenPosition;
  /** Null when there is no roster to pick from, or the plan is over. */
  seat: PickerSeat | null;
  getSlotIntentProps: GetIntentPrefetchProps<SlotRef>;
}) => {
  const canSchedule = usePlanControls(plan.serviceTypeId).canScheduleTeam(
    position.teamId
  );
  const slot = slotOf(position);
  const label = `Assign ${position.positionName} on ${position.teamName}`;
  const content = (
    <>
      <span
        aria-hidden
        className="border-input text-muted-foreground flex size-6 shrink-0 items-center justify-center rounded-full border border-dashed"
      >
        {canSchedule ? <UserPlus className="size-3" /> : null}
      </span>
      <span className="min-w-0 flex-1 truncate font-medium">
        {position.positionName}
        <span className="text-muted-foreground font-normal">
          {" "}
          · {position.teamName}
        </span>
      </span>
      <span className="text-muted-foreground tabular-nums">
        {position.openCount > 1 ? `${position.openCount} open` : "Open"}
      </span>
    </>
  );
  if (!canSchedule) {
    return (
      <Item size="flush" className="flex-nowrap">
        {content}
      </Item>
    );
  }
  if (seat !== null) {
    return (
      <SeatPicker
        seat={seat}
        title={position.positionName}
        label={label}
        size="flush"
        announce
        canClose
        triggerProps={getSlotIntentProps(slot)}
      >
        {content}
      </SeatPicker>
    );
  }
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
      aria-label={label}
      {...getSlotIntentProps(slot)}
    >
      {content}
    </Item>
  );
};

/** How many open positions a team's row names; Lineup has the rest. */
const NAMED_POSITIONS = 3;

/** "Needs Keys, Drums (2)", or "Needs Keys, Drums, Bass and 2 more" early on. */
const describeNeeds = (positions: readonly OpenPosition[]): string => {
  const names = positions
    .slice(0, NAMED_POSITIONS)
    .map(({ positionName, openCount }) =>
      openCount === 1 ? positionName : `${positionName} (${openCount})`
    )
    .join(", ");
  const more = positions.length - NAMED_POSITIONS;
  return more > 0 ? `Needs ${names} and ${more} more` : `Needs ${names}`;
};

/** How full a team is, and who it needs. While it has open positions, it opens the first of them in Assign. */
const TeamRow = ({
  plan,
  team,
  openPositions,
  getSlotIntentProps,
}: {
  plan: PlanRef;
  team: TeamStaffing;
  openPositions: readonly OpenPosition[];
  getSlotIntentProps: GetIntentPrefetchProps<SlotRef>;
}) => {
  const canSchedule = usePlanControls(plan.serviceTypeId).canScheduleTeam(
    team.teamId
  );
  const [firstOpen] = openPositions;
  const filled = team.confirmed + team.pending;
  const total = filled + team.open;
  const content = (
    <>
      {/* Level with the team's own line when what it needs goes under. */}
      <span
        className={cn(
          "text-muted-foreground -my-0.5 flex size-6 shrink-0 items-center justify-center",
          firstOpen !== undefined && "self-start"
        )}
      >
        <TeamPickerIcon teamName={team.teamName} />
      </span>
      <span className="min-w-0 flex-1 text-sm">
        <span className="flex items-center gap-3">
          <span className="min-w-0 flex-1 truncate font-medium">
            {team.teamName}
          </span>
          <FilledBar
            confirmed={team.confirmed}
            pending={team.pending}
            total={total}
            className="h-1.5 w-24 shrink-0 max-[22rem]:hidden lg:w-36"
          />
          <span
            className={cn(
              "w-9 text-right tabular-nums",
              team.open === 0
                ? "text-muted-foreground"
                : "text-foreground font-medium"
            )}
          >
            {filled}/{total}
          </span>
        </span>
        {firstOpen === undefined ? null : (
          <span className="text-muted-foreground block">
            {describeNeeds(openPositions)}
          </span>
        )}
      </span>
    </>
  );
  return firstOpen === undefined || !canSchedule ? (
    <Item size="flush" className="flex-nowrap">
      {content}
    </Item>
  ) : (
    <Item
      size="flush"
      className="flex-nowrap"
      render={
        <Link
          {...planSlotLink({
            ...plan,
            view: "assign",
            teamId: firstOpen.teamId,
            positionId: firstOpen.positionId,
          })}
        />
      }
      aria-label={`${team.teamName}, ${filled} of ${total} filled. ${describeNeeds(openPositions)}`}
      {...getSlotIntentProps(slotOf(firstOpen))}
    >
      {content}
    </Item>
  );
};

const describeStaffing = (staffing: PlanStaffing): string | null =>
  staffing.total === 0
    ? null
    : `${staffing.confirmed + staffing.pending} of ${staffing.total} filled`;

export const PeopleCard = ({
  plan,
  staffing,
  seatFor,
  getSlotIntentProps,
}: {
  plan: PlanRef;
  staffing: PlanStaffing | null;
  seatFor: (position: OpenPosition) => PickerSeat | null;
  getSlotIntentProps: GetIntentPrefetchProps<SlotRef>;
}) => {
  const [showsUsuallyOpen, setShowsUsuallyOpen] = useState(false);
  const positionRow = (position: OpenPosition) => (
    <li key={`${position.teamId}:${position.positionId}`}>
      <OpenPositionRow
        plan={plan}
        position={position}
        seat={seatFor(position)}
        getSlotIntentProps={getSlotIntentProps}
      />
    </li>
  );
  return (
    <Panel>
      <PanelHeading
        title="People"
        summary={
          staffing === null ? <SummarySkeleton /> : describeStaffing(staffing)
        }
        opens={<Link {...viewLink(plan, "lineup")} />}
      />
      <PanelBody render={<ul />}>
        {staffing === null ? (
          <RowsSkeleton rows={6} />
        ) : (
          <>
            {staffing.teams.map((team) => (
              <li key={team.teamId}>
                <TeamRow
                  plan={plan}
                  team={team}
                  openPositions={staffing.openPositions.filter(
                    ({ teamId }) => teamId === team.teamId
                  )}
                  getSlotIntentProps={getSlotIntentProps}
                />
              </li>
            ))}
            {staffing.teams.length === 0 &&
            staffing.usuallyOpenPositions.length === 0 ? (
              <EmptyRow>No positions yet.</EmptyRow>
            ) : null}
            {staffing.usuallyOpenPositions.length === 0 ? null : (
              <li>
                <UsuallyOpenToggle
                  size="flush"
                  count={staffing.usuallyOpenPositions.reduce(
                    (sum, { openCount }) => sum + openCount,
                    0
                  )}
                  open={showsUsuallyOpen}
                  onToggle={() => {
                    setShowsUsuallyOpen((shown) => !shown);
                  }}
                />
              </li>
            )}
            {showsUsuallyOpen
              ? staffing.usuallyOpenPositions.map(positionRow)
              : null}
          </>
        )}
      </PanelBody>
    </Panel>
  );
};

/** "3 songs · 54:00 service"; services with an order of their own say their length over their songs. */
const describeOrder = (
  order: PlanOrder,
  services: readonly ServiceLength[] | null,
  newSongs: ReadonlySet<string> | undefined
): string | null => {
  const length =
    services?.length === 1 ? formatDuration(order.serviceLength) : null;
  if (order.songs.length === 0) {
    return length === null ? null : `${length} service`;
  }
  // A song in both the morning and the evening is one to learn.
  const newCount = new Set(
    order.songs.flatMap(({ id, songId }) =>
      newSongs?.has(id) === true ? [songId] : []
    )
  ).size;
  const count =
    order.songs.length === 1 ? "1 song" : `${order.songs.length} songs`;
  const songs = newCount === 0 ? count : `${count}, ${newCount} new`;
  return length === null ? songs : `${songs} · ${length}`;
};

/** "6:00 PM", and how long that service is planned to run, over its songs. */
const ServiceRow = ({ length }: { length: ServiceLength }) => {
  const timeZone = useOrganizationTimeZone();
  const planned = formatDuration(length.planned);
  return length.time === null ? null : (
    <li className="bg-muted/40 flex min-h-9 items-center justify-between gap-3 px-3.5 text-sm tabular-nums">
      <h3 className="font-medium">
        {formatTimeOfDay(length.time.startsAt, timeZone)}
      </h3>
      {planned === null ? null : (
        <span className="text-muted-foreground">{planned}</span>
      )}
    </li>
  );
};

const SongRow = ({
  song,
  number,
  isWithoutFiles,
  isNew,
  newcomers,
}: {
  song: PlanSong;
  /** Its place among the songs sung; null for a backup. */
  number: number | null;
  isWithoutFiles: boolean;
  isNew: boolean;
  newcomers?: SongNewcomers;
}) => (
  <li className="relative flex min-h-11 items-center gap-3 px-3.5 text-sm">
    <span className="text-muted-foreground w-4 shrink-0 text-center tabular-nums">
      {number}
    </span>
    <span className="min-w-0 flex-1 truncate font-medium">
      {song.songId === null ? (
        song.title
      ) : (
        <SongLink
          songId={song.songId}
          arrangementId={song.arrangementId}
          keyId={song.keyId}
          wholeRow
        >
          {song.title}
        </SongLink>
      )}
    </span>
    {isNew ? <NewSongMark /> : null}
    {newcomers === undefined ? null : (
      <SongNewcomersMark title={song.title} newcomers={newcomers} />
    )}
    {isWithoutFiles ? (
      <span className="text-status-scheduled shrink-0">No files</span>
    ) : null}
    {song.keyLabel === null ? (
      <span className="text-status-scheduled">No key</span>
    ) : (
      <span className="w-10 text-right font-semibold">{song.keyLabel}</span>
    )}
  </li>
);

export const SongsCard = ({
  plan,
  order,
  services,
  withoutFiles,
  newSongs,
  newcomers,
  changedSongs = 0,
}: {
  plan: PlanRef;
  order: PlanOrder | null;
  /** Each service's own items, or one with the whole order; null until the times are known. */
  services: readonly ServiceLength[] | null;
  /** Songs with nothing to practice from. */
  withoutFiles?: ReadonlySet<string>;
  /** Songs the church has never sung. */
  newSongs?: ReadonlySet<string>;
  /** Who the songs are new to. */
  newcomers?: PlanNewcomers;
  /** How many changed since the person last looked at them; the Order tab says how. */
  changedSongs?: number;
}) => {
  const serviceOf = new Map(
    services?.flatMap((service) =>
      service.items.map(({ id }) => [id, service] as const)
    )
  );
  return (
    <Panel>
      <PanelHeading
        title="Songs"
        summary={
          order === null ? (
            <SummarySkeleton />
          ) : (
            <>
              {describeOrder(order, services, newSongs)}
              {changedSongs === 0 ? null : (
                <span className="text-status-scheduled ml-2 whitespace-nowrap">
                  {changedSongs} changed
                </span>
              )}
            </>
          )
        }
        opens={<Link {...viewLink(plan, "plan")} />}
      />
      <PanelBody render={<ol />}>
        {order === null ? <RowsSkeleton rows={3} /> : null}
        {order?.songs.length === 0 && order.spares.length === 0 ? (
          <EmptyRow>No songs yet.</EmptyRow>
        ) : null}
        {order?.songs.map((song, index, songs) => {
          const service = serviceOf.get(song.id);
          const isFirst =
            service !== undefined &&
            service !== serviceOf.get(songs[index - 1]?.id ?? "");
          return (
            <Fragment key={song.id}>
              {isFirst ? <ServiceRow length={service} /> : null}
              <SongRow
                song={song}
                number={index + 1}
                isWithoutFiles={withoutFiles?.has(song.id) === true}
                isNew={newSongs?.has(song.id) === true}
                newcomers={newcomers?.bySong.get(song.id)}
              />
            </Fragment>
          );
        })}
        {newcomers === undefined ||
        newcomers.toEverySong.length === 0 ? null : (
          <li className="flex min-h-11 items-center px-3.5 pl-10.5">
            <NewToEverySongMark people={newcomers.toEverySong} />
          </li>
        )}
        {order?.spares.map(({ reason, songs }) => (
          <Fragment key={reason}>
            <li className="bg-muted/40 flex min-h-9 items-center px-3.5 text-sm">
              <h3 className="text-muted-foreground font-medium">{reason}</h3>
            </li>
            {songs.map((song) => (
              <SongRow
                key={song.id}
                song={song}
                number={null}
                isWithoutFiles={withoutFiles?.has(song.id) === true}
                isNew={newSongs?.has(song.id) === true}
              />
            ))}
          </Fragment>
        ))}
      </PanelBody>
    </Panel>
  );
};

const timeTypeLabel: Record<PlanTime["timeType"], string> = {
  service: "Service",
  rehearsal: "Rehearsal",
  other: "Other",
};

export const TimesCard = ({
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
        title="Times"
        opens={<Link {...viewLink(plan, "times")} />}
      />
      <PanelBody render={<ul />}>
        {schedule === null ? <RowsSkeleton rows={2} /> : null}
        {schedule?.times.length === 0 ? (
          <EmptyRow>No times yet.</EmptyRow>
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

/**
 * Readiness across the top, then the rest packed into two columns. Rows not loaded yet count
 * as an ordinary Sunday's, which is also what the skeletons draw.
 */
export const OverviewLayout = ({
  readiness,
  staffing,
  order,
  schedule,
  people,
  songs,
  times,
  notes = null,
  files,
}: {
  /** Null for someone who can't act on any of it. */
  readiness: ReactNode;
  staffing: PlanStaffing | null;
  order: PlanOrder | null;
  schedule: PlanSchedule | null;
  people: ReactNode;
  songs: ReactNode;
  times: ReactNode;
  /** Null while there are none to show, so an ordinary plan has no empty card. */
  notes?: { rows: number; card: ReactNode } | null;
  files: ReactNode;
}) => (
  <PageScrollArea>
    <div className="flex flex-col gap-3 pt-1">
      {readiness}
      <PackedColumns
        cards={[
          { key: "people", rows: staffing?.teams.length ?? 6, card: people },
          {
            key: "songs",
            rows:
              order === null
                ? 4
                : order.songs.length +
                  order.spares.flatMap(({ songs: spare }) => spare).length,
            card: songs,
          },
          { key: "times", rows: schedule?.times.length ?? 3, card: times },
          ...(notes === null ? [] : [{ key: "notes", ...notes }]),
          { key: "files", rows: 0, card: files },
        ]}
      />
    </div>
  </PageScrollArea>
);

/** A stand-in for handlers the loading overview never calls. */
const ignore = () => {
  // Nothing to prefetch or open while the plan loads.
};

const noSeat = () => null;
const noIntent: GetIntentPrefetchProps<SlotRef> = () => ({
  onPointerEnter: ignore,
  onPointerLeave: ignore,
  onFocus: ignore,
  onBlur: ignore,
});

/** The overview's cards as they look before anything loads, for the route fallback. */
export const PlanOverviewSkeleton = ({ plan }: { plan: PlanRef }) => (
  <OverviewLayout
    readiness={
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
    }
    staffing={null}
    order={null}
    schedule={null}
    people={
      <PeopleCard
        plan={plan}
        staffing={null}
        seatFor={noSeat}
        getSlotIntentProps={noIntent}
      />
    }
    songs={<SongsCard plan={plan} order={null} services={null} />}
    times={<TimesCard plan={plan} schedule={null} />}
    files={null}
  />
);
