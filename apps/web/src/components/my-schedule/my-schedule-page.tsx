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
import type { ReactNode } from "react";
import { useCallback, useState } from "react";

import { BlockDaysDialog } from "@/components/my-schedule/block-days-dialog";
import { ScheduleCalendar } from "@/components/my-schedule/schedule-calendar";
import { ScheduleEntryRow } from "@/components/my-schedule/schedule-entry-row";
import { PageShell } from "@/components/page-shell";
import { QueryDataBoundary } from "@/components/query-data-boundary";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMySchedule } from "@/hooks/use-my-schedule";
import type { MyScheduleEntry } from "@/hooks/use-my-schedule";
import { useRemoveBlockout } from "@/hooks/use-my-schedule-mutations";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { currentDate } from "@/lib/clock";

const PAGE_GRID =
  "grid grid-cols-1 items-start gap-x-12 gap-y-8 @4xl:grid-cols-[minmax(0,1fr)_20rem] @4xl:grid-rows-[auto_minmax(0,1fr)]";

const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <section className="flex min-w-0 flex-col gap-1">
    <h2 className="text-base font-semibold tracking-tight">{title}</h2>
    {children}
  </section>
);

const RowsSkeleton = ({ rows }: { rows: number }) => (
  <div className="flex flex-col gap-6 py-3">
    {Array.from({ length: rows }, (_, index) => (
      <div key={index} className="flex items-center gap-4">
        <Skeleton variant="text" className="h-9 w-14 shrink-0" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton variant="text" className="h-3.5 w-40 max-w-full" />
          <Skeleton variant="text" className="h-3.5 w-64 max-w-full" />
        </div>
      </div>
    ))}
  </div>
);

export const MySchedulePageSkeleton = () => (
  <PageShell label="Loading my schedule" busy>
    <div className={PAGE_GRID}>
      <RowsSkeleton rows={5} />
      <Skeleton className="aspect-square w-full @4xl:row-span-2" />
    </div>
  </PageShell>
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
    <li className="flex min-h-11 items-center gap-4 py-2 text-sm">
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

/** What else is on the request's day: a blockout, or another service. */
const noteFor = (
  entry: MyScheduleEntry,
  dayOf: (entry: MyScheduleEntry) => string,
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

  const dayOf = (entry: MyScheduleEntry) =>
    formatCalendarDayInTimeZone(entry.sortDate, orgTimeZone);
  const statusByDay = new Map<string, MyScheduleStatus>([
    ...confirmed.map((entry) => [dayOf(entry), "confirmed"] as const),
    // An unanswered request needs the person, so it wins a shared day.
    ...pending.map((entry) => [dayOf(entry), "pending"] as const),
  ]);
  // The dialog names every request it would decline, so it waits for the whole schedule.
  const loaded = scheduleQuery.data !== undefined && !scheduleQuery.hasNextPage;

  const rows = (listed: readonly MyScheduleEntry[]) => (
    <ul className="flex flex-col">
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
    </ul>
  );

  return (
    <PageShell>
      <h1 className="sr-only">My schedule</h1>
      <div className={PAGE_GRID}>
        {pending.length > 0 ? (
          <Section title="Waiting for your answer">{rows(pending)}</Section>
        ) : null}

        <div className="flex flex-col gap-4 @4xl:sticky @4xl:top-0 @4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1">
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
          />
          <Button
            variant="secondary"
            disabled={!loaded}
            onClick={() => {
              setPicked({ startDay: todayKey, endDay: todayKey });
            }}
          >
            Block days
          </Button>
        </div>

        <div className="flex min-w-0 flex-col gap-8">
          <QueryDataBoundary
            title="Couldn't load your schedule"
            query={scheduleQuery}
          >
            <Section title="Coming up">
              {scheduleQuery.data === undefined ? (
                <RowsSkeleton rows={4} />
              ) : (
                rows(confirmed)
              )}
              {loaded && confirmed.length === 0 ? (
                <p className="text-muted-foreground py-2 text-sm">
                  Nothing scheduled.
                </p>
              ) : null}
            </Section>
          </QueryDataBoundary>
          <QueryDataBoundary
            title="Couldn't load your blocked days"
            query={failedDatesQuery ?? blockoutsQuery}
          >
            {blockouts.length > 0 ? (
              <Section title="Blocked">
                <ul className="flex flex-col">
                  {blockouts.map((blockout) => (
                    <BlockoutRow key={blockout.id} blockout={blockout} />
                  ))}
                </ul>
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
