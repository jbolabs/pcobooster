import type {
  PeopleDashboardPerson,
  Blockout,
  PeopleDashboardMonth,
  PeopleDashboardMonthDay,
  PeopleDashboardPersonDetail,
} from "@pcobooster/contracts/http/people-schemas";
import { blockoutsByDay as groupBlockoutsByDay } from "@pcobooster/planning-center-models/blockouts";
import {
  describeLastServed,
  describeNextServing,
} from "@pcobooster/planning-center-models/serving-summary";
import { ChevronLeft, ChevronRight } from "@pcobooster/ui/icons";
import { Link } from "@tanstack/react-router";
import { useMemo } from "react";

import { BlockPersonDays } from "@/components/people/block-person-days";
import { formatWeekday } from "@/components/people/calendar";
import { CommitmentStatus } from "@/components/people/commitment-status";
import { PersonBlockouts } from "@/components/people/person-blockouts";
import { PersonMonthCalendar } from "@/components/people/person-month-calendar";
import { PersonPositions } from "@/components/people/person-positions";
import {
  CommitmentEntryText,
  CommitmentLegend,
} from "@/components/people/shared-components";
import { TirednessMetric } from "@/components/people/tiredness-metric";
import { buttonVariants } from "@/components/ui/button-variants";
import { Metric } from "@/components/ui/metric";
import {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeading,
  PanelSection,
} from "@/components/ui/panel";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { PersonBlockoutsQuery } from "@/hooks/use-person-blockouts";
import { useCanSchedule } from "@/hooks/use-person-openings";

const countLabel = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;

const describeMonth = (monthDays: readonly PeopleDashboardMonthDay[]) => {
  const services = new Set(
    monthDays.flatMap((entry) => (entry.kind === "service" ? [entry.day] : []))
  ).size;
  const rehearsals = new Set(
    monthDays.flatMap((entry) =>
      entry.kind === "rehearsal" ? [entry.day] : []
    )
  ).size;
  if (services === 0 && rehearsals === 0) {
    return "Nothing scheduled";
  }
  const parts = [countLabel(services, "service day", "service days")];
  if (rehearsals > 0) {
    parts.push(countLabel(rehearsals, "rehearsal", "rehearsals"));
  }
  return parts.join(" · ");
};

const dayKeyInMonth = (month: PeopleDashboardMonth, day: number): string =>
  `${month.year}-${String(month.monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** Every service and rehearsal in the month, in date order. */
const CommitmentList = ({
  person,
  todayKey,
  month,
  monthDays,
  blockoutsByDay,
}: {
  person: PeopleDashboardPerson;
  todayKey: string;
  month: PeopleDashboardMonth;
  monthDays: readonly PeopleDashboardMonthDay[];
  blockoutsByDay: ReadonlyMap<number, readonly Blockout[]>;
}) => {
  if (monthDays.length === 0) {
    return (
      <p className="text-muted-foreground px-3.5 py-3 text-sm">
        Nothing scheduled in {month.label.split(" ")[0]}.
      </p>
    );
  }
  return (
    <ol className="divide-hairline flex flex-col divide-y">
      {monthDays.map((entry) => (
        <li
          key={`${entry.day}:${entry.kind}:${entry.positionName ?? ""}:${entry.serviceTypeName ?? ""}:${entry.status ?? ""}`}
          className="row-fill has-[a]:active:before:bg-muted relative flex min-h-11 items-center gap-3 px-3.5 py-2.5"
        >
          <span className="text-muted-foreground w-12 shrink-0 text-xs tabular-nums">
            {formatWeekday(month, entry.day)}{" "}
            <span className="text-foreground text-sm font-medium">
              {entry.day}
            </span>
          </span>
          {/* Wraps, so the service type is never cut off. */}
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm">
              {entry.kind === "rehearsal" ? (
                <span className="text-muted-foreground">Rehearsal · </span>
              ) : null}
              <CommitmentEntryText entry={entry} rowLink />
            </span>
            {blockoutsByDay.has(entry.day) ? (
              <span className="text-status-declined text-xs font-medium">
                Blocked out
              </span>
            ) : null}
          </span>
          <CommitmentStatus
            entry={entry}
            person={person}
            isPast={dayKeyInMonth(month, entry.day) < todayKey}
          />
        </li>
      ))}
    </ol>
  );
};

const MonthNavigation = ({
  personId,
  previousMonth,
  nextMonth,
}: {
  personId: string;
  previousMonth: string;
  nextMonth: string;
}) => (
  <div className="flex items-center gap-1">
    <Link
      to="/people/$personId"
      params={{ personId }}
      search={{ month: previousMonth }}
      resetScroll={false}
      aria-label="Previous month"
      className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
    >
      <ChevronLeft />
    </Link>
    <Link
      to="/people/$personId"
      params={{ personId }}
      search={{ month: nextMonth }}
      resetScroll={false}
      aria-label="Next month"
      className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
    >
      <ChevronRight />
    </Link>
  </div>
);

const ServingNumbers = ({
  person: { rhythm, tirednessDays },
  teamLoad,
}: {
  person: PeopleDashboardPerson;
  teamLoad: string | null;
}) => (
  // Sized by the page's own width (the inset is a container), so an open sidebar counts.
  <Panel>
    <PanelCells className="grid-cols-2 @3xl:grid-cols-4">
      <TirednessMetric days={tirednessDays} teamLoad={teamLoad} />
      <Metric
        label="Served, last 30 days"
        value={String(rhythm.servedDays30)}
        details={describeLastServed(rhythm)}
      />
      <Metric
        label="Scheduled, next 30 days"
        value={String(rhythm.upcomingDays30)}
        details={describeNextServing(rhythm)}
      />
      <Metric
        label="Declined, last 6 months"
        value={
          rhythm.requests180 === 0
            ? "-"
            : `${rhythm.declined180} of ${rhythm.requests180}`
        }
      />
    </PanelCells>
  </Panel>
);

export const PersonDetailBody = ({
  data,
  teamLoad,
  blockouts,
  todayKey,
  isPlaceholderData,
}: {
  data: PeopleDashboardPersonDetail;
  /** How their load compares with their team's, when it is heavy. */
  teamLoad: string | null;
  blockouts: PersonBlockoutsQuery;
  todayKey: string;
  isPlaceholderData: boolean;
}) => {
  const { person, month } = data;
  const orgTimeZone = useOrganizationTimeZone();
  // Planning Center lets Schedulers and up block days for their people.
  const canSchedule = useCanSchedule();
  const blockoutsByDay = useMemo(
    () => groupBlockoutsByDay(month, blockouts.data ?? [], orgTimeZone),
    [blockouts.data, month, orgTimeZone]
  );
  return (
    <div
      className="stale-while-busy grid grid-cols-1 items-start gap-3 @5xl:grid-cols-[minmax(0,1fr)_20rem]"
      aria-busy={isPlaceholderData}
    >
      <section className="flex min-w-0 flex-col gap-3">
        <ServingNumbers person={person} teamLoad={teamLoad} />
        <Panel>
          <PanelHeading
            title={month.label}
            summary={describeMonth(person.monthDays)}
            action={
              <MonthNavigation
                personId={person.id}
                previousMonth={data.previousMonth}
                nextMonth={data.nextMonth}
              />
            }
          />
          <PanelBody>
            <div className="divide-hairline grid grid-cols-1 @max-2xl:divide-y @2xl:grid-cols-[17rem_minmax(0,1fr)] @2xl:divide-x">
              <div className="flex flex-col gap-3 p-3.5">
                <PersonMonthCalendar
                  month={month}
                  monthDays={person.monthDays}
                  blockoutsByDay={blockoutsByDay}
                />
                <CommitmentLegend>
                  {blockoutsByDay.size > 0 ? (
                    <span className="flex items-center gap-1.5">
                      <span
                        aria-hidden
                        className="blocked-stripes size-2.5 rounded-xs"
                      />
                      Blocked out
                    </span>
                  ) : null}
                </CommitmentLegend>
              </div>
              <div className="flex min-w-0 flex-col">
                <CommitmentList
                  person={person}
                  todayKey={todayKey}
                  month={month}
                  monthDays={person.monthDays}
                  blockoutsByDay={blockoutsByDay}
                />
                {data.requestBudget.unresolvedRehearsalTimes > 0 ? (
                  <p className="text-muted-foreground px-3.5 py-2.5 text-xs">
                    Planning Center doesn’t list some rehearsal times, so those
                    show on the service date.
                  </p>
                ) : null}
              </div>
            </div>
          </PanelBody>
        </Panel>
      </section>

      <aside className="flex flex-col gap-3">
        <Panel>
          <PanelHeading
            title="Blockouts"
            action={
              canSchedule ? (
                <BlockPersonDays
                  person={person}
                  todayKey={todayKey}
                  orgTimeZone={orgTimeZone}
                />
              ) : undefined
            }
          />
          <PanelBody>
            <PanelSection>
              <PersonBlockouts
                personId={person.id}
                canUnblock={canSchedule}
                query={blockouts}
                orgTimeZone={orgTimeZone}
                todayKey={todayKey}
              />
            </PanelSection>{" "}
          </PanelBody>
        </Panel>
        <PersonPositions personId={person.id} />
      </aside>
    </div>
  );
};
