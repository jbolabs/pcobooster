import type { MyBlockout } from "@pcobooster/contracts/http/my-schedule";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  dayToBlock,
  formatDaySpan,
  joinPositions,
  monthKeyOf,
  requestNote,
  requestsWithoutNote,
  statusByDay,
} from "@pcobooster/planning-center-models/my-schedule";
import type {
  DaySpan,
  MyScheduleService,
} from "@pcobooster/planning-center-models/my-schedule";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import type { ReactNode } from "react";
import { useCallback, useState } from "react";

import { LoadErrorPage } from "@/components/load-error";
import { BlockDaysDialog } from "@/components/my-schedule/block-days-dialog";
import { BlockoutEffects } from "@/components/my-schedule/blockout-effects";
import { ImportCalendar } from "@/components/my-schedule/import-calendar";
import {
  MySchedulePageSkeleton,
  PAGE_GRID,
} from "@/components/my-schedule/my-schedule-skeletons";
import { ScheduleCalendar } from "@/components/my-schedule/schedule-calendar";
import { ScheduleEntryRow } from "@/components/my-schedule/schedule-entry-row";
import { SongsToLearn } from "@/components/my-schedule/songs-to-learn";
import { PageShell } from "@/components/page-shell";
import { QueryDataBoundary } from "@/components/query-data-boundary";
import { SectionHeader } from "@/components/section-header";
import { Button } from "@/components/ui/button";
import {
  Panel,
  PanelBody,
  PanelHeading,
  PanelRows,
  PanelSection,
} from "@/components/ui/panel";
import { useKeptState } from "@/hooks/use-kept-state";
import { useMySchedule } from "@/hooks/use-my-schedule";
import type { MyScheduleEntry } from "@/hooks/use-my-schedule";
import {
  useAcceptWithUndo,
  useAddBlockouts,
  useUnblockMeWithUndo,
} from "@/hooks/use-my-schedule-mutations";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSendHeldRemovals } from "@/hooks/use-send-held-removals";
import { currentDate } from "@/lib/clock";
import { ReplayMask } from "@/lib/replay-mask";

/** The next few services, so the songs to learn for them stay in view; one more is never hidden alone. */
const COLLAPSED_SERVICES = 3;

const Section = ({
  title,
  count,
  action,
  children,
}: {
  title: string;
  count?: number;
  action?: ReactNode;
  children: ReactNode;
}) => (
  <Panel>
    <PanelHeading
      title={title}
      summary={count === undefined || count === 0 ? undefined : count}
      action={action}
    />
    {children}
  </Panel>
);

const BlockoutRow = ({ blockout }: { blockout: MyBlockout }) => {
  const unblock = useUnblockMeWithUndo();
  const { startsAt, endsAt, timeZone, allDay, repeats, reason } = blockout;
  const days = formatDaySpan(blockout);
  const detail = [
    allDay
      ? ""
      : `${formatTimeOfDay(startsAt, timeZone)} to ${formatTimeOfDay(endsAt, timeZone)}`,
    repeats ? "Repeats" : "",
  ]
    .filter((part) => part !== "")
    .join(" · ");
  return (
    <li className="flex min-h-11 items-center gap-4 px-3.5 py-2 text-sm">
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{days}</span>
        {detail === "" && reason === "" ? null : (
          <span className="text-muted-foreground block">
            {detail}
            {detail === "" || reason === "" ? null : " · "}
            <ReplayMask>{reason}</ReplayMask>
          </span>
        )}
      </span>
      {/* Planning Center asks which repeats to remove, so those are edited there. */}
      {repeats ? null : (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Unblock ${days}`}
          onClick={() => {
            unblock(blockout);
          }}
        >
          Unblock
        </Button>
      )}
    </li>
  );
};

/** Accepts every request with nothing else on its day. The rest say why they are left. */
const AcceptTogether = ({
  requests,
  clear,
  disabled,
  orgTimeZone,
}: {
  requests: readonly MyScheduleService<MyScheduleEntry>[];
  clear: readonly MyScheduleService<MyScheduleEntry>[];
  disabled: boolean;
  orgTimeZone: string;
}) => {
  const acceptWithUndo = useAcceptWithUndo(orgTimeZone);
  if (clear.length < 2) {
    return null;
  }
  const isEvery = clear.length === requests.length;
  return (
    <Button
      size="sm"
      disabled={disabled}
      aria-label={isEvery ? undefined : `Accept ${clear.length} requests`}
      onClick={() => {
        acceptWithUndo(clear);
      }}
    >
      {isEvery ? "Accept all" : `Accept ${clear.length}`}
    </Button>
  );
};

/** Requests to answer, what is coming up with its songs, and the days the person is away. */
export const MySchedulePage = () => {
  useSendHeldRemovals();
  const orgTimeZone = useOrganizationTimeZone();
  const todayKey = formatCalendarDayInTimeZone(currentDate(), orgTimeZone);
  const {
    scheduleQuery,
    blockoutsQuery,
    failedDatesQuery,
    pending,
    confirmed,
    entries,
    blockouts,
    blockedDates,
  } = useMySchedule();
  const addBlockouts = useAddBlockouts(orgTimeZone);
  const [month, setMonth] = useKeptState("mySchedule.month", () =>
    monthKeyOf(todayKey)
  );
  const [showsAll, setShowsAll] = useKeptState(
    "mySchedule.showsAll",
    () => false
  );
  const [picked, setPicked] = useState<DaySpan | null>(null);
  const [pointedDay, setPointedDay] = useState<string | null>(null);
  /** Plans whose positions the person chose to answer one by one. */
  const [separate, setSeparate] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const closeDialog = useCallback(() => {
    setPicked(null);
  }, []);

  const dayOf = (entry: MyScheduleEntry) =>
    formatCalendarDayInTimeZone(entry.sortDate, orgTimeZone);
  // The dialog names every request it would decline, so it waits for the whole schedule.
  const loaded = scheduleQuery.data !== undefined && !scheduleQuery.hasNextPage;

  // Blocking a day names what else is on it, and is never offered twice.
  const knowsBlocked =
    loaded &&
    blockoutsQuery.data !== undefined &&
    failedDatesQuery === undefined;

  // With neither list there is nothing to act on, so one message replaces the page.
  const nothingLoaded =
    scheduleQuery.data === undefined &&
    scheduleQuery.error !== null &&
    blockoutsQuery.data === undefined &&
    blockoutsQuery.error !== null;
  if (nothingLoaded) {
    return (
      <PageShell layout="center">
        <h1 className="sr-only">My schedule</h1>
        <LoadErrorPage
          title="Couldn’t load your schedule"
          error={scheduleQuery.error}
          retrying={scheduleQuery.isFetching || blockoutsQuery.isFetching}
          onRetry={() => {
            void scheduleQuery.refetch();
            void blockoutsQuery.refetch();
          }}
        />
      </PageShell>
    );
  }

  // Requests go above everything else, so nothing shows until it's known whether there are any.
  if (scheduleQuery.isPending) {
    return <MySchedulePageSkeleton />;
  }

  const rows = (services: readonly MyScheduleService<MyScheduleEntry>[]) => (
    <ul className="divide-hairline flex flex-col divide-y">
      {services.map(({ service: entry, positions }) => (
        <ScheduleEntryRow
          key={entry.id}
          service={entry}
          positions={positions}
          orgTimeZone={orgTimeZone}
          note={
            entry.status === "pending"
              ? requestNote(entry, entries, blockedDates, orgTimeZone)
              : null
          }
          blockDay={
            knowsBlocked ? dayToBlock(entry, blockedDates, orgTimeZone) : null
          }
          entries={entries}
          onPoint={(pointed) => {
            setPointedDay(pointed ? dayOf(entry) : null);
          }}
          onSeparate={() => {
            setSeparate(new Set([...separate, entry.planId]));
          }}
        />
      ))}
    </ul>
  );

  const requests = joinPositions(pending, separate);
  const upcoming = joinPositions(confirmed, separate);
  const listed =
    showsAll || upcoming.length <= COLLAPSED_SERVICES + 1
      ? upcoming
      : upcoming.slice(0, COLLAPSED_SERVICES);

  return (
    <PageShell>
      <SectionHeader title="My schedule" />
      <div className={PAGE_GRID}>
        {requests.length > 0 ? (
          <Section
            title="Waiting for your answer"
            count={requests.length}
            action={
              <AcceptTogether
                requests={requests}
                clear={requestsWithoutNote(
                  requests,
                  entries,
                  blockedDates,
                  orgTimeZone
                )}
                disabled={!knowsBlocked}
                orgTimeZone={orgTimeZone}
              />
            }
          >
            <PanelBody>{rows(requests)}</PanelBody>
          </Section>
        ) : null}

        <div className="flex min-w-0 flex-col gap-3">
          <QueryDataBoundary
            title="Couldn’t load your schedule"
            query={scheduleQuery}
          >
            <Section title="Coming up" count={upcoming.length}>
              <PanelBody>
                {rows(listed)}
                {listed.length < upcoming.length ? (
                  <PanelRows>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setShowsAll(true);
                      }}
                    >
                      Show all {upcoming.length}
                    </Button>
                  </PanelRows>
                ) : null}
              </PanelBody>
              {loaded && confirmed.length === 0 ? (
                <PanelSection>
                  <span className="text-muted-foreground">
                    Nothing scheduled.
                  </span>
                </PanelSection>
              ) : null}
            </Section>
            <SongsToLearn
              entries={entries}
              todayKey={todayKey}
              orgTimeZone={orgTimeZone}
            />
          </QueryDataBoundary>
        </div>

        <div className="w-full @4xl:sticky @4xl:top-0 @4xl:col-start-2 @4xl:row-span-3 @4xl:row-start-1">
          <ScheduleCalendar
            month={month}
            onMonthChange={setMonth}
            todayKey={todayKey}
            statusByDay={statusByDay(entries, orgTimeZone)}
            blocked={blockedDates}
            markedDay={pointedDay}
            picked={picked}
            disabled={!loaded}
            onPick={setPicked}
            onBlockDays={() => {
              setPicked({ startDay: todayKey, endDay: todayKey });
            }}
            importAction={
              <ImportCalendar
                disabled={!loaded || blockoutsQuery.data === undefined}
                todayKey={todayKey}
                entries={entries}
                blocked={blockedDates}
                orgTimeZone={orgTimeZone}
              />
            }
          />
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <QueryDataBoundary
            title="Couldn’t load your blocked days"
            query={failedDatesQuery ?? blockoutsQuery}
          >
            {blockouts.length > 0 ? (
              <Section title="Blocked" count={blockouts.length}>
                <PanelBody render={<ul />}>
                  {blockouts.map((blockout) => (
                    <BlockoutRow key={blockout.id} blockout={blockout} />
                  ))}
                </PanelBody>
              </Section>
            ) : null}
          </QueryDataBoundary>
        </div>
      </div>
      <BlockDaysDialog
        span={picked}
        heading="Block days"
        reasonPlaceholder="Optional, your leaders see it"
        todayKey={todayKey}
        blocked={blockedDates}
        addBlockouts={addBlockouts}
        renderEffects={(spans) => (
          <BlockoutEffects
            spans={spans}
            entries={entries}
            orgTimeZone={orgTimeZone}
          />
        )}
        onClose={closeDialog}
      />
    </PageShell>
  );
};
