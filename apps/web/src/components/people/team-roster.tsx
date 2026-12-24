import type {
  PeopleDashboardPerson,
  PeopleDashboardRosterPerson,
} from "@pcobooster/contracts/http/people-schemas";
import {
  measureTiredness,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  PersonIdentitySkeleton,
  PersonLineSkeleton,
} from "@/components/people/people-skeletons";
import {
  PersonSignalBadge,
  PersonSignalIcon,
} from "@/components/people/person-signal";
import {
  PersonAvatar,
  PersonRowButton,
} from "@/components/people/shared-components";
import { TirednessScore } from "@/components/people/tiredness-score";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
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
import { listRowProps } from "@/lib/list-navigation";
import type { PeopleDashboardRow } from "@/lib/people-dashboard";
import { ReplayMask } from "@/lib/replay-mask";
import {
  describePersonSignal,
  formatDayKey,
  isRosterSignal,
} from "@/lib/team-health";
import type { PersonSignal } from "@/lib/team-health";

type RosterSort = "name" | "lastServed" | "tiredness";

const sortLabels: Record<RosterSort, string> = {
  name: "Person",
  lastServed: "Last served",
  tiredness: "Tiredness",
};

/** Names A to Z in roster order (by last name); longest since serving first; most tired first. */
const sortDirection: Record<RosterSort, "ascending" | "descending"> = {
  name: "ascending",
  lastServed: "ascending",
  tiredness: "descending",
};

interface IndexedRow {
  row: PeopleDashboardRow;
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

const SortHeader = ({
  sort,
  current,
  onSort,
  className,
}: {
  sort: RosterSort;
  current: RosterSort;
  onSort: (sort: RosterSort) => void;
  className?: string;
}) => {
  const active = sort === current;
  const direction = sortDirection[sort];
  return (
    <TableHead className={className} aria-sort={active ? direction : "none"}>
      <Button
        variant="ghost"
        size="sm"
        className="-ml-3.25"
        onClick={() => {
          onSort(sort);
        }}
      >
        {sortLabels[sort]}
        {active && direction === "ascending" ? (
          <ArrowUp aria-hidden data-icon="inline-end" />
        ) : null}
        {active && direction === "descending" ? (
          <ArrowDown aria-hidden data-icon="inline-end" />
        ) : null}
      </Button>
    </TableHead>
  );
};

const SignalBadges = ({ signals }: { signals: readonly PersonSignal[] }) => {
  if (signals.length === 0) {
    return null;
  }
  return (
    <span className="flex flex-wrap gap-1">
      {signals.map((signal) => (
        <PersonSignalBadge key={signal.kind} signal={signal} />
      ))}
    </span>
  );
};

const isTired = ({ tirednessDays }: PeopleDashboardPerson) =>
  tirednessLevel(measureTiredness(tirednessDays)) === "tired";

const responsesLabel = ({ rhythm }: PeopleDashboardPerson) => {
  const parts: string[] = [];
  if (rhythm.declined180 > 0) {
    parts.push(`${rhythm.declined180} declined`);
  }
  if (rhythm.pendingUpcoming > 0) {
    parts.push(`${rhythm.pendingUpcoming} pending`);
  }
  return parts.join(" · ");
};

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

const COLUMN_COUNT = 6;
const NO_SIGNALS: readonly PersonSignal[] = [];

const rosterSignals = (
  signalsById: ReadonlyMap<string, readonly PersonSignal[]>,
  personId: string
) => (signalsById.get(personId) ?? NO_SIGNALS).filter(isRosterSignal);

interface TeamRosterProps {
  rows: readonly PeopleDashboardRow[];
  signalsById: ReadonlyMap<string, readonly PersonSignal[]>;
  /** The roster itself has not loaded yet. */
  isLoading: boolean;
  empty: string;
  /** Below the rows, such as how many people are shown and a way to load more. */
  footer?: ReactNode;
  getPersonIntentProps: GetIntentPrefetchProps<PeopleDashboardRosterPerson>;
  onOpenPerson: (person: PeopleDashboardRosterPerson) => void;
}

/** Everyone in scope with how they have been serving and responding. */
export const TeamRoster = ({
  rows,
  signalsById,
  isLoading,
  empty,
  footer,
  getPersonIntentProps,
  onOpenPerson,
}: TeamRosterProps) => {
  const [sort, setSort] = useState<RosterSort>("name");
  const sorted = useMemo(
    () =>
      rows
        .map((row, index) => ({ row, index }))
        .toSorted(compareRows(sort))
        .map(({ row }) => row),
    [rows, sort]
  );

  return (
    <Panel className="shrink-0">
      {/* The columns need the page's width, not the screen's: a tablet's sidebar takes its share. */}
      <div className="hidden @3xl:block">
        <Table className="table-fixed">
          <TableHeader>
            <TableRow className="[&>th]:h-9">
              <SortHeader
                sort="name"
                current={sort}
                onSort={setSort}
                className="w-[28%]"
              />
              <SortHeader
                sort="lastServed"
                current={sort}
                onSort={setSort}
                className="w-[13%]"
              />
              <TableHead className="w-[13%]">Next</TableHead>
              <SortHeader
                sort="tiredness"
                current={sort}
                onSort={setSort}
                className="w-[15%]"
              />
              <TableHead className="w-[14%]">Responses</TableHead>
              <TableHead>Signals</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading
              ? Array.from({ length: 6 }, (_, index) => (
                  <TableRow key={index}>
                    <TableCell>
                      <PersonIdentitySkeleton index={index} />
                    </TableCell>
                    {Array.from({ length: COLUMN_COUNT - 1 }, (_cell, cell) => (
                      <TableCell key={cell}>
                        <NotLoaded loading />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : null}
            {!isLoading && sorted.length === 0 ? (
              <TableRow>
                <TableCell colSpan={COLUMN_COUNT} className="text-center">
                  {empty}
                </TableCell>
              </TableRow>
            ) : null}
            {isLoading
              ? null
              : sorted.map(({ person, member, loading }) => (
                  <TableRow
                    key={person.id}
                    className="cursor-pointer"
                    {...getPersonIntentProps(person)}
                    onClick={() => {
                      onOpenPerson(person);
                    }}
                  >
                    <TableCell>
                      <div className="flex min-w-0 items-center gap-3">
                        <PersonAvatar person={person} />
                        <div className="min-w-0">
                          <Link
                            {...listRowProps}
                            to="/people/$personId"
                            params={{ personId: person.id }}
                            className="focus-visible:outline-ring block w-full truncate text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
                            onClick={(event) => {
                              event.stopPropagation();
                            }}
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
                      Array.from(
                        { length: COLUMN_COUNT - 1 },
                        (_cell, cell) => (
                          <TableCell key={cell}>
                            <NotLoaded loading={loading} />
                          </TableCell>
                        )
                      )
                    ) : (
                      <>
                        <TableCell>
                          {member.rhythm.lastServedOn === null
                            ? "6+ months"
                            : formatDayKey(member.rhythm.lastServedOn)}
                        </TableCell>
                        <TableCell>
                          {member.rhythm.nextServingOn === null ? (
                            <span className="text-muted-foreground">
                              Not scheduled
                            </span>
                          ) : (
                            formatDayKey(member.rhythm.nextServingOn)
                          )}
                        </TableCell>
                        <TableCell>
                          <TirednessScore days={member.tirednessDays} meter />
                        </TableCell>
                        <TableCell>
                          <span className="text-muted-foreground block truncate">
                            {responsesLabel(member)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <SignalBadges
                            signals={rosterSignals(signalsById, person.id)}
                          />
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      </div>
      <div className="divide-border/60 flex flex-col divide-y @3xl:hidden">
        {isLoading
          ? Array.from({ length: 4 }, (_, index) => (
              <PersonLineSkeleton key={index} index={index} />
            ))
          : null}
        {!isLoading && sorted.length === 0 ? (
          <p className="text-muted-foreground px-2 py-3 text-sm">{empty}</p>
        ) : null}
        {isLoading
          ? null
          : sorted.map(({ person, member }) => {
              const [firstSignal] =
                member === null ? [] : rosterSignals(signalsById, person.id);
              return (
                <div key={person.id}>
                  <PersonRowButton
                    person={person}
                    getPersonIntentProps={getPersonIntentProps}
                    onOpenPerson={onOpenPerson}
                    size="flush"
                  >
                    <PersonAvatar person={person} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        <ReplayMask>{person.name}</ReplayMask>
                      </span>
                      {member === null ? (
                        // Teams come with the roster; dates follow once activity loads.
                        <span className="text-muted-foreground block truncate text-xs">
                          {person.teams.join(", ")}
                        </span>
                      ) : (
                        <span className="text-muted-foreground block truncate text-xs">
                          {isTired(member) ? (
                            <>
                              <span className="text-status-declined">
                                Tired
                              </span>
                              {" · "}
                            </>
                          ) : null}
                          {member.rhythm.lastServedOn === null
                            ? "No serving in 6 months"
                            : `Last ${formatDayKey(member.rhythm.lastServedOn)}`}
                          {" · "}
                          {member.rhythm.nextServingOn === null
                            ? "Not scheduled"
                            : `Next ${formatDayKey(member.rhythm.nextServingOn)}`}
                        </span>
                      )}
                    </span>
                    {firstSignal === undefined ? null : (
                      <Badge variant="outline" className="shrink-0">
                        <PersonSignalIcon signal={firstSignal} />
                        {describePersonSignal(firstSignal).label}
                      </Badge>
                    )}
                  </PersonRowButton>
                </div>
              );
            })}
      </div>
      {footer === undefined ? null : (
        <div className="border-border/60 text-muted-foreground flex flex-wrap items-center gap-x-1 border-t px-3.5 py-2 text-xs">
          {footer}
        </div>
      )}
    </Panel>
  );
};
