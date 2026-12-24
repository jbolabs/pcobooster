import type {
  PeopleDashboardRosterPerson,
  PeopleDashboardTeam,
} from "@pcobooster/contracts/http/people-schemas";
import { Link } from "@tanstack/react-router";
import { useMemo } from "react";

import { CoverageNote } from "@/components/people/dashboard-progress";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { HoverLabel } from "@/components/ui/hover-card";
import { Item, ItemList } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useTeamPositionPeople } from "@/hooks/use-team-position-people";
import type {
  PeopleDashboardData,
  PeopleDashboardRow,
} from "@/lib/people-dashboard";
import { ReplayMask } from "@/lib/replay-mask";
import { computeTeamCoverage, describeTeamCoverage } from "@/lib/team-coverage";
import type { PositionCoverage, PositionPerson } from "@/lib/team-coverage";
import { formatDayKey } from "@/lib/team-health";
import { cn } from "@/lib/utils";

type GetPersonIntentProps = GetIntentPrefetchProps<PeopleDashboardRosterPerson>;

const teamName = (team: PeopleDashboardTeam) =>
  team.serviceTypeName === null
    ? team.name
    : `${team.name} · ${team.serviceTypeName}`;

const describeDepth = ({
  depth,
  activeCount,
  filledByTags,
  people,
}: PositionCoverage) => {
  if (depth === "loading") {
    return "Loading";
  }
  if (depth === "idle") {
    if (people.length > 0) {
      return "Not served lately";
    }
    return filledByTags ? "Filled by tags" : "No one assigned";
  }
  return activeCount === 1 ? "One person" : `${activeCount} people`;
};

const describePerson = ({ lastServedOn, assignedOn }: PositionPerson) => {
  if (lastServedOn !== null) {
    return `Last served this ${formatDayKey(lastServedOn)}`;
  }
  return assignedOn === null
    ? "Not in the last 6 months"
    : `Not in the last 6 months. Assigned ${formatDayKey(assignedOn)}.`;
};

const PositionRow = ({
  position,
  getPersonIntentProps,
}: {
  position: PositionCoverage;
  getPersonIntentProps: GetPersonIntentProps;
}) => (
  <li className="flex flex-col gap-x-6 gap-y-1 py-2.5 text-sm @2xl:flex-row">
    <div className="flex shrink-0 items-baseline justify-between gap-3 @2xl:w-64">
      <span
        className={cn(
          "min-w-0 font-medium",
          position.depth === "idle" && "text-muted-foreground"
        )}
      >
        {position.name}
      </span>
      <span
        className={cn(
          "shrink-0 text-xs tabular-nums",
          position.depth === "single"
            ? "text-status-scheduled font-medium"
            : "text-muted-foreground"
        )}
      >
        {describeDepth(position)}
      </span>
    </div>
    <ul className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1">
      {position.people.map((entry) => (
        <li key={entry.person.id}>
          <HoverLabel
            label={
              position.depth === "loading"
                ? "Loading schedule"
                : describePerson(entry)
            }
            trigger={
              <Link
                to="/people/$personId"
                params={{ personId: entry.person.id }}
                className={cn(
                  "underline-offset-2 hover:underline pointer-coarse:inline-block pointer-coarse:py-1.5",
                  entry.active ? "text-foreground" : "text-muted-foreground"
                )}
                {...getPersonIntentProps(entry.person)}
              />
            }
          >
            <ReplayMask>{entry.person.name}</ReplayMask>
          </HoverLabel>
        </li>
      ))}
    </ul>
  </li>
);

const matchesPosition = (position: PositionCoverage, query: string) =>
  [position.name, ...position.people.map(({ person }) => person.name)]
    .join(" ")
    .toLowerCase()
    .includes(query);

const TeamCoverage = ({
  team,
  rows,
  query,
  todayKey,
  getPersonIntentProps,
}: {
  team: PeopleDashboardTeam;
  /** The scope's rows; the team's own are picked out here. */
  rows: readonly PeopleDashboardRow[];
  query: string;
  todayKey: string;
  getPersonIntentProps: GetPersonIntentProps;
}) => {
  const { data, isError, isFetching, refetch } = useTeamPositionPeople(team.id);
  const coverage = useMemo(() => {
    const personIds = new Set(team.personIds);
    return data === undefined
      ? undefined
      : computeTeamCoverage(
          team.id,
          data.positions,
          rows.filter((row) => personIds.has(row.person.id)),
          todayKey
        );
  }, [data, rows, team, todayKey]);
  const normalizedQuery = query.trim().toLowerCase();
  const shown = coverage?.filter((position) =>
    matchesPosition(position, normalizedQuery)
  );
  const settled =
    coverage?.every(({ depth }) => depth !== "loading") === true &&
    coverage.length > 0;

  if (normalizedQuery !== "" && shown?.length === 0) {
    return null;
  }
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{teamName(team)}</CardTitle>
        {settled ? (
          <CardDescription>{describeTeamCoverage(coverage)}</CardDescription>
        ) : null}
      </CardHeader>
      <CardContent>
        {shown === undefined && !isError ? (
          <div
            className="flex flex-col gap-2"
            aria-busy
            aria-label="Loading positions"
          >
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} variant="control" className="h-8" />
            ))}
          </div>
        ) : null}
        {shown === undefined && isError ? (
          <div
            className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm"
            aria-live="polite"
          >
            <span className="text-destructive">Positions failed to load.</span>
            <Button
              variant="outline"
              size="xs"
              disabled={isFetching}
              onClick={() => {
                void refetch();
              }}
            >
              Retry
            </Button>
          </div>
        ) : null}
        {coverage?.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            This team has no positions.
          </p>
        ) : null}
        <ul className="divide-border/40 -my-2.5 divide-y empty:hidden">
          {shown?.map((position) => (
            <PositionRow
              key={position.id}
              position={position}
              getPersonIntentProps={getPersonIntentProps}
            />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
};

/** How many people each position can count on, and where one absence leaves nobody. */
export const PeopleCoverageView = ({
  dashboard,
  teamIds,
  query,
  todayKey,
  isLoadingSample,
  canLoadMore,
  onLoadMore,
  onChooseTeam,
  getPersonIntentProps,
}: {
  dashboard: PeopleDashboardData | undefined;
  /** The scope's teams; null for every team, where the viewer picks one first. */
  teamIds: readonly string[] | null;
  query: string;
  todayKey: string;
  isLoadingSample: boolean;
  canLoadMore: boolean;
  onLoadMore: () => void;
  onChooseTeam: (teamId: string) => void;
  getPersonIntentProps: GetPersonIntentProps;
}) => {
  if (dashboard === undefined) {
    return <Skeleton variant="control" className="h-64" />;
  }
  if (teamIds === null) {
    const normalizedQuery = query.trim().toLowerCase();
    const matches = dashboard.teams.filter((team) =>
      teamName(team).toLowerCase().includes(normalizedQuery)
    );
    return (
      <div className="flex flex-col gap-3">
        <p className="text-muted-foreground text-sm">Choose a team.</p>
        <ItemList>
          {matches.map((team) => (
            <Item
              key={team.id}
              size="row"
              render={<button type="button" aria-label={teamName(team)} />}
              onClick={() => {
                onChooseTeam(team.id);
              }}
            >
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {teamName(team)}
              </span>
              <span className="text-muted-foreground text-xs tabular-nums">
                {team.personIds.length === 1
                  ? "1 person"
                  : `${team.personIds.length} people`}
              </span>
            </Item>
          ))}
        </ItemList>
      </div>
    );
  }
  const scopedIds = new Set(teamIds);
  const teams = dashboard.teams.filter((team) => scopedIds.has(team.id));
  return (
    <div className="flex flex-col gap-3">
      {canLoadMore ? (
        <p className="text-muted-foreground text-sm">
          <CoverageNote
            coverage={dashboard.coverage}
            isLoading={isLoadingSample}
            canLoadMore={canLoadMore}
            onLoadMore={onLoadMore}
          />
        </p>
      ) : null}
      {teams.map((team) => (
        <TeamCoverage
          key={team.id}
          team={team}
          rows={dashboard.scopeRows}
          query={query}
          todayKey={todayKey}
          getPersonIntentProps={getPersonIntentProps}
        />
      ))}
    </div>
  );
};
