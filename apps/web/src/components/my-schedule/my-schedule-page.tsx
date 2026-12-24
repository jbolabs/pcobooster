import type { MyBlockout } from "@pcobooster/contracts/http/my-schedule";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  formatDaySpan,
  monthKeyOf,
  spanCoversDay,
} from "@pcobooster/planning-center-models/my-schedule";
import type {
  DaySpan,
  MyScheduleStatus,
} from "@pcobooster/planning-center-models/my-schedule";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import { CalendarCheck, CalendarOff, MailQuestionMark } from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, useState } from "react";

import { LoadErrorPage } from "@/components/load-error";
import { BlockDaysDialog } from "@/components/my-schedule/block-days-dialog";
import {
  PAGE_GRID,
  ScheduleRowsSkeleton,
} from "@/components/my-schedule/my-schedule-skeletons";
import { OpenSpotsPanel } from "@/components/my-schedule/open-spots-panel";
import { ScheduleCalendar } from "@/components/my-schedule/schedule-calendar";
import { ScheduleEntryRow } from "@/components/my-schedule/schedule-entry-row";
import { PageShell } from "@/components/page-shell";
import { QueryDataBoundary } from "@/components/query-data-boundary";
import { Button } from "@/components/ui/button";
import {
  Panel,
  PanelBody,
  PanelHeading,
  PanelSection,
} from "@/components/ui/panel";
import { useMySchedule } from "@/hooks/use-my-schedule";
import type { MyScheduleEntry } from "@/hooks/use-my-schedule";
import { useRemoveBlockout } from "@/hooks/use-my-schedule-mutations";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { currentDate } from "@/lib/clock";

const Section = ({
  icon,
  title,
  count,
  children,
}: {
  icon: ReactNode;
  title: string;
  count?: number;
  children: ReactNode;
}) => (
  <Panel>
    <PanelHeading
      icon={icon}
      title={title}
      summary={count === undefined || count === 0 ? undefined : count}
    />
    {children}
  </Panel>
);

const BlockoutRow = ({ blockout }: { blockout: MyBlockout }) => {
  const removeBlockout = useRemoveBlockout();
  const { startsAt, endsAt, timeZone, allDay, repeats, reason } = blockout;
  const days = formatDaySpan(blockout);
  const detail = [
    allDay
      ? ""
      : `${formatTimeOfDay(startsAt, timeZone)} to ${formatTimeOfDay(endsAt, timeZone)}`,
    repeats ? "Repeats" : "",
    reason,
  ]
    .filter((part) => part !== "")
    .join(" · ");
  return (
    <li className="flex min-h-11 items-center gap-4 px-3.5 py-2 text-sm">
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{days}</span>
        {detail === "" ? null : (
          <span className="text-muted-foreground block">{detail}</span>
        )}
      </span>
      {/* Planning Center asks which repeats to remove, so those are edited there. */}
      {repeats ? null : (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Unblock ${days}`}
          onClick={() => {
            removeBlockout.mutate(blockout.id);
          }}
        >
          Unblock
        </Button>
      )}
    </li>
  );
};

type DatedPlan = Pick<MyScheduleEntry, "planId" | "sortDate">;

/** What else is on a request's or an open spot's day: a blockout, or another service. */
const noteFor = (
  entry: DatedPlan,
  dayOf: (entry: DatedPlan) => string,
  entries: readonly MyScheduleEntry[],
  blocked: readonly DaySpan[]
): string | null => {
  const day = dayOf(entry);
  if (blocked.some((span) => spanCoversDay(span, day))) {
    return "You blocked this day";
  }
  const other = entries.find(
    (candidate) =>
      candidate.status === "confirmed" &&
      candidate.planId !== entry.planId &&
      dayOf(candidate) === day
  );
  return other === undefined
    ? null
    : `Also serving at ${other.serviceTypeName} that day`;
};

/** Requests to answer, what is coming up, and the days the person is away. */
export const MySchedulePage = () => {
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
  const [month, setMonth] = useState(() => monthKeyOf(todayKey));
  const [picked, setPicked] = useState<DaySpan | null>(null);
  const [pointedDay, setPointedDay] = useState<string | null>(null);
  const closeDialog = useCallback(() => {
    setPicked(null);
  }, []);

  const dayOf = (entry: DatedPlan) =>
    formatCalendarDayInTimeZone(entry.sortDate, orgTimeZone);
  const statusByDay = new Map<string, MyScheduleStatus>([
    ...confirmed.map((entry) => [dayOf(entry), "confirmed"] as const),
    // An unanswered request needs the person, so it wins a shared day.
    ...pending.map((entry) => [dayOf(entry), "pending"] as const),
  ]);
  // The dialog names every request it would decline, so it waits for the whole schedule.
  const loaded = scheduleQuery.data !== undefined && !scheduleQuery.hasNextPage;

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
          title="Couldn't load your schedule"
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

  const rows = (listed: readonly MyScheduleEntry[]) => (
    <PanelBody render={<ul />}>
      {listed.map((entry) => (
        <ScheduleEntryRow
          key={entry.id}
          entry={entry}
          orgTimeZone={orgTimeZone}
          note={
            entry.status === "pending"
              ? noteFor(entry, dayOf, entries, blockedDates)
              : null
          }
          onPoint={(pointed) => {
            setPointedDay(pointed ? dayOf(entry) : null);
          }}
        />
      ))}
    </PanelBody>
  );

  return (
    <PageShell>
      <h1 className="sr-only">My schedule</h1>
      <div className={PAGE_GRID}>
        {pending.length > 0 ? (
          <Section
            icon={<MailQuestionMark />}
            title="Waiting for your answer"
            count={pending.length}
          >
            {rows(pending)}
          </Section>
        ) : null}

        <div className="w-full @4xl:sticky @4xl:top-0 @4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1">
          <ScheduleCalendar
            month={month}
            onMonthChange={setMonth}
            todayKey={todayKey}
            statusByDay={statusByDay}
            blocked={blockedDates}
            markedDay={pointedDay}
            picked={picked}
            disabled={!loaded}
            onPick={setPicked}
            onBlockDays={() => {
              setPicked({ startDay: todayKey, endDay: todayKey });
            }}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <QueryDataBoundary
            title="Couldn't load your schedule"
            query={scheduleQuery}
          >
            <Section
              icon={<CalendarCheck />}
              title="Coming up"
              count={confirmed.length}
            >
              {scheduleQuery.data === undefined ? (
                <ScheduleRowsSkeleton rows={4} />
              ) : (
                rows(confirmed)
              )}
              {loaded && confirmed.length === 0 ? (
                <PanelSection>
                  <span className="text-muted-foreground">
                    Nothing scheduled.
                  </span>
                </PanelSection>
              ) : null}
            </Section>
          </QueryDataBoundary>
          <OpenSpotsPanel
            orgTimeZone={orgTimeZone}
            noteFor={(spot) => noteFor(spot, dayOf, entries, blockedDates)}
            onPoint={(spot) => {
              setPointedDay(spot === null ? null : dayOf(spot));
            }}
          />
          <QueryDataBoundary
            title="Couldn't load your blocked days"
            query={failedDatesQuery ?? blockoutsQuery}
          >
            {blockouts.length > 0 ? (
              <Section
                icon={<CalendarOff />}
                title="Blocked"
                count={blockouts.length}
              >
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
        todayKey={todayKey}
        entries={entries}
        orgTimeZone={orgTimeZone}
        onClose={closeDialog}
      />
    </PageShell>
  );
};
