import type {
  PeopleDashboardPerson,
  PeopleDashboardRosterPerson,
} from "@pcobooster/contracts/http/people-schemas";
import {
  measureTiredness,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Users } from "lucide-react";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  PersonIdentitySkeleton,
  PersonLineSkeletonList,
} from "@/components/people/people-skeletons";
import {
  PersonAvatar,
  PersonRowButton,
} from "@/components/people/shared-components";
import { TirednessScore } from "@/components/people/tiredness-score";
import { Button } from "@/components/ui/button";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useKeptState } from "@/hooks/use-kept-state";
import { listRowProps } from "@/lib/list-navigation";
import type { PeopleDashboardRow } from "@/lib/people-dashboard";
import { ReplayMask } from "@/lib/replay-mask";
import { formatDayKey } from "@/lib/team-health";
import type { KeptState } from "@/lib/visit-trail";

const NOBODY = "No one is on these teams.";

type RosterSort = KeptState["people.sort"];

const sortLabels: Record<Exclude<RosterSort, "name">, string> = {
  lastServed: "Last served",
  tiredness: "Tiredness",
};

/** Longest since serving first; most tired first. */
const sortDirection: Record<
  Exclude<RosterSort, "name">,
  "ascending" | "descending"
> = {
  lastServed: "ascending",
  tiredness: "descending",
};

interface IndexedRow {
  row: RosterRow;
  /** Roster order, which is by last name. */
  index: number;
}

const compareMembers = (
  sort: Exclude<RosterSort, "name">,
  a: PeopleDashboardPerson,
  b: PeopleDashboardPerson
) => {
  if (sort === "tiredness") {
    return (
      measureTiredness(b.tirednessDays) - measureTiredness(a.tirednessDays)
    );
  }
  // People who have not served sort first, then the longest since serving.
  return (a.rhythm.lastServedOn ?? "").localeCompare(
    b.rhythm.lastServedOn ?? ""
  );
};

const compareRows =
  (sort: RosterSort) =>
  (a: IndexedRow, b: IndexedRow): number => {
    if (sort === "name") {
      return a.index - b.index;
    }
    const { member: aMember } = a.row;
    const { member: bMember } = b.row;
    // People still loading keep roster order below everyone loaded.
    if (aMember === null || bMember === null) {
      if (aMember !== bMember) {
        return aMember === null ? 1 : -1;
      }
      return a.index - b.index;
    }
    return compareMembers(sort, aMember, bMember) || a.index - b.index;
  };

/** A column's heading; when the list sorts, pressing it again goes back to names A to Z. */
const ColumnHead = ({
  sort,
  sorting,
  className,
}: {
  sort: Exclude<RosterSort, "name">;
  sorting: PeopleTableProps["sorting"];
  className: string;
}) => {
  if (sorting === undefined) {
    return (
      <TableHead className={className}>
        <span className="text-muted-foreground text-xs">
          {sortLabels[sort]}
        </span>
      </TableHead>
    );
  }
  const active = sort === sorting.sort;
  const direction = sortDirection[sort];
  const Arrow = direction === "ascending" ? ArrowUp : ArrowDown;
  return (
    <TableHead className={className} aria-sort={active ? direction : "none"}>
      <Button
        variant="ghost"
        size="xs"
        className="-ml-2.5"
        onClick={() => {
          sorting.onSort(active ? "name" : sort);
        }}
      >
        {sortLabels[sort]}
        {active ? <Arrow aria-hidden data-icon="inline-end" /> : null}
      </Button>
    </TableHead>
  );
};

const isTired = ({ tirednessDays }: PeopleDashboardPerson) =>
  tirednessLevel(measureTiredness(tirednessDays)) === "tired";

/** What a cell shows before someone's activity arrives: a placeholder, or a dash if it won't. */
const NotLoaded = ({ loading }: { loading: boolean }) =>
  loading ? (
    <Skeleton variant="text" className="h-3 w-full max-w-16" />
  ) : (
    <span className="text-muted-foreground">-</span>
  );

const describeRoles = (
  person: PeopleDashboardRosterPerson,
  member: PeopleDashboardPerson | null
) => {
  const teams = person.teams.join(", ");
  if (member === null || member.roles.length === 0) {
    return teams;
  }
  const roles = member.roles.join(", ");
  return teams === "" ? roles : `${teams} · ${roles}`;
};

const COLUMN_COUNT = 5;
/** A titled list longer than this shows only its first rows until asked for all of them. */
const MAX_OPEN_ROWS = 8;
const COLLAPSED_ROWS = 6;
const SKELETON_ROWS = 6;

export interface RosterRow extends PeopleDashboardRow {
  /** What stands out about them, in words. */
  notes: readonly string[];
  /** Stands in for their next date, such as a way to schedule them. */
  action?: ReactNode;
}

const shortDate = (dayKey: string | null, missing: string) =>
  dayKey === null ? (
    <span className="text-muted-foreground">{missing}</span>
  ) : (
    formatDayKey(dayKey)
  );

const WideRow = ({
  row: { person, member, loading, notes, action },
  getPersonIntentProps,
}: {
  row: RosterRow;
  getPersonIntentProps: GetIntentPrefetchProps<PeopleDashboardRosterPerson>;
}) => (
  <TableRow className="relative" {...getPersonIntentProps(person)}>
    <TableCell>
      <div className="-my-1 flex min-w-0 items-center gap-3">
        <PersonAvatar person={person} />
        <div className="min-w-0">
          <Link
            {...listRowProps}
            to="/people/$personId"
            params={{ personId: person.id }}
            className="focus-visible:outline-ring block w-full truncate text-left text-sm font-medium after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <ReplayMask>{person.name}</ReplayMask>
          </Link>
          <p className="text-muted-foreground truncate text-xs">
            {describeRoles(person, member)}
          </p>
        </div>
      </div>
    </TableCell>
    {member === null ? (
      Array.from({ length: COLUMN_COUNT - 1 }, (_cell, cell) => (
        <TableCell key={cell}>
          <NotLoaded loading={loading} />
        </TableCell>
      ))
    ) : (
      <>
        <TableCell>
          {shortDate(member.rhythm.lastServedOn, "Not in 6 months")}
        </TableCell>
        <TableCell>
          {action === undefined || member.rhythm.nextServingOn !== null ? (
            shortDate(member.rhythm.nextServingOn, "Not scheduled")
          ) : (
            // Above the row's own link, which covers it.
            <span className="relative z-1">{action}</span>
          )}
        </TableCell>
        <TableCell>
          <TirednessScore days={member.tirednessDays} />
        </TableCell>
        <TableCell className="whitespace-normal">
          <span className="text-muted-foreground">{notes.join(" · ")}</span>
        </TableCell>
      </>
    )}
  </TableRow>
);

const servingDates = ({ rhythm }: PeopleDashboardPerson) =>
  [
    rhythm.lastServedOn === null
      ? "No serving in 6 months"
      : `Last ${formatDayKey(rhythm.lastServedOn)}`,
    rhythm.nextServingOn === null
      ? "Not scheduled"
      : `Next ${formatDayKey(rhythm.nextServingOn)}`,
  ].join(" · ");

const NarrowRow = ({
  row: { person, member, notes, action },
  detail,
  getPersonIntentProps,
}: {
  row: RosterRow;
  detail: "notes" | "dates";
  getPersonIntentProps: GetIntentPrefetchProps<PeopleDashboardRosterPerson>;
}) => {
  // Teams come with the roster; the rest follows once activity loads.
  let line = person.teams.join(", ");
  if (member !== null) {
    line =
      detail === "notes" && notes.length > 0
        ? notes.join(" · ")
        : servingDates(member);
  }
  return (
    <div className="flex items-center">
      <PersonRowButton
        className="min-w-0 flex-1"
        person={person}
        getPersonIntentProps={getPersonIntentProps}
        size="flush"
      >
        <PersonAvatar person={person} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            <ReplayMask>{person.name}</ReplayMask>
          </span>
          <span className="text-muted-foreground line-clamp-2 block text-xs">
            {line}
          </span>
        </span>
        {member !== null && isTired(member) ? (
          <span className="text-status-declined shrink-0 text-xs">Tired</span>
        ) : null}
      </PersonRowButton>
      {action === undefined ||
      (member !== null && member.rhythm.nextServingOn !== null) ? null : (
        <span className="shrink-0 pr-3.5 empty:hidden">{action}</span>
      )}
    </div>
  );
};

interface PeopleTableProps {
  icon: ReactNode;
  title: string;
  rows: readonly RosterRow[];
  /** The people are not known yet, so their rows are placeholders. */
  isLoading: boolean;
  /** What phones show under a name, where the columns don't fit. */
  detail: "notes" | "dates";
  /** Shows the first few rows until asked for all of them. */
  collapsible?: boolean;
  /** Lets the dates and tiredness headings sort the rows. */
  sorting?: { sort: RosterSort; onSort: (sort: RosterSort) => void };
  /** Below the rows, such as how many people are shown and a way to load more. */
  footer?: ReactNode;
  getPersonIntentProps: GetIntentPrefetchProps<PeopleDashboardRosterPerson>;
}

/** People under a title, in the same columns as every other list on the page. */
export const PeopleTable = ({
  icon,
  title,
  rows,
  isLoading,
  detail,
  collapsible = false,
  sorting,
  footer,
  getPersonIntentProps,
}: PeopleTableProps) => {
  const [expanded, setExpanded] = useState(false);
  const overflows = collapsible && rows.length > MAX_OPEN_ROWS;
  const shown = overflows && !expanded ? rows.slice(0, COLLAPSED_ROWS) : rows;
  const skeletonRows = collapsible ? 3 : SKELETON_ROWS;
  const isEmpty = !isLoading && rows.length === 0;
  const heading = (
    <span className="flex min-w-0 items-center gap-2">
      <span
        aria-hidden
        className="text-muted-foreground shrink-0 [&_svg]:size-4"
      >
        {icon}
      </span>
      <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
      {isLoading ? null : (
        <span className="text-muted-foreground ml-1 text-sm font-normal tabular-nums">
          {rows.length}
        </span>
      )}
    </span>
  );
  return (
    // Clipped rather than hidden, so the headings can stick to the top of the page.
    <Panel className="shrink-0 overflow-clip">
      {/* The columns need the page's width, not the screen's: a tablet's sidebar takes its share. */}
      <div className="hidden @3xl:block">
        <Table className="table-fixed">
          {/* The offset is the space above the first thing on a page. */}
          <TableHeader className="sticky -top-4 z-10">
            <TableRow>
              <TableHead className="w-[32%]">{heading}</TableHead>
              <ColumnHead
                sort="lastServed"
                sorting={sorting}
                className="w-[13%]"
              />
              <TableHead className="w-[15%]">
                <span className="text-muted-foreground text-xs">Next</span>
              </TableHead>
              <ColumnHead
                sort="tiredness"
                sorting={sorting}
                className="w-[13%]"
              />
              <TableHead>
                <span className="sr-only">Notes</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading
              ? Array.from({ length: skeletonRows }, (_, index) => (
                  <TableRow key={index}>
                    <TableCell>
                      <div className="-my-1">
                        <PersonIdentitySkeleton index={index} />
                      </div>
                    </TableCell>
                    {Array.from({ length: COLUMN_COUNT - 1 }, (_cell, cell) => (
                      <TableCell key={cell}>
                        <NotLoaded loading />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : shown.map((row) => (
                  <WideRow
                    key={row.person.id}
                    row={row}
                    getPersonIntentProps={getPersonIntentProps}
                  />
                ))}
            {isEmpty ? (
              <TableRow>
                <TableCell colSpan={COLUMN_COUNT} className="text-center">
                  {NOBODY}
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
      <div className="@3xl:hidden">
        <PanelHeader>
          <div className="pl-2">{heading}</div>
        </PanelHeader>
        <PanelBody>
          {isLoading ? <PersonLineSkeletonList rows={skeletonRows} /> : null}
          {isEmpty ? (
            <p className="text-muted-foreground px-3.5 py-3 text-sm">
              {NOBODY}
            </p>
          ) : null}
          {isLoading
            ? null
            : shown.map((row) => (
                <NarrowRow
                  key={row.person.id}
                  row={row}
                  detail={detail}
                  getPersonIntentProps={getPersonIntentProps}
                />
              ))}
        </PanelBody>
      </div>
      {overflows ? (
        <div className="border-border/60 border-t px-1.5 py-1.5">
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              setExpanded((value) => !value);
            }}
          >
            {expanded ? "Show fewer" : `Show all ${rows.length}`}
          </Button>
        </div>
      ) : null}
      {footer === undefined ? null : (
        <div className="border-border/60 text-muted-foreground flex flex-wrap items-center gap-x-1 border-t px-3.5 py-2 text-xs">
          {footer}
        </div>
      )}
    </Panel>
  );
};

/** Everyone in scope who isn't listed for a reason above; the headings sort them. */
export const TeamRoster = ({
  rows,
  ...table
}: Omit<PeopleTableProps, "sorting" | "collapsible" | "icon">) => {
  const [sort, setSort] = useKeptState("people.sort", () => "name");
  const sorted = useMemo(
    () =>
      rows
        .map((row, index) => ({ row, index }))
        .toSorted(compareRows(sort))
        .map(({ row }) => row),
    [rows, sort]
  );
  return (
    <PeopleTable
      {...table}
      icon={<Users />}
      rows={sorted}
      sorting={{ sort, onSort: setSort }}
    />
  );
};
