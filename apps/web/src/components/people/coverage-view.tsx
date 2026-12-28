import type {
  PeopleDashboardRosterPerson,
  PeopleDashboardTeam,
} from "@pcobooster/contracts/http/people-schemas";
import { matchesSearchText } from "@pcobooster/planning-center-models/search-text";
import {
  computeTeamCoverage,
  describePositionDepth,
  describePositionPerson,
  describeTeamCoverage,
} from "@pcobooster/planning-center-models/team-coverage";
import type { PositionCoverage } from "@pcobooster/planning-center-models/team-coverage";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import type { ReactElement } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { AddToPosition } from "@/components/people/add-to-position";
import { CoverageNote } from "@/components/people/dashboard-progress";
import {
  CoverageViewSkeleton,
  PositionRowsSkeleton,
} from "@/components/people/people-skeletons";
import { HoverLabel } from "@/components/ui/hover-card";
import { Item, ItemList } from "@/components/ui/item";
import { Panel, PanelBody, PanelHeading } from "@/components/ui/panel";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useCanSchedule } from "@/hooks/use-person-openings";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { useTeamPositionPeople } from "@/hooks/use-team-position-people";
import { readFailureOf } from "@/lib/load-failure";
import type {
  PeopleDashboardData,
  PeopleDashboardRow,
} from "@/lib/people-dashboard";
import { ReplayMask } from "@/lib/replay-mask";
import { cn } from "@/lib/utils";

type GetPersonIntentProps = GetIntentPrefetchProps<PeopleDashboardRosterPerson>;

const teamName = (team: PeopleDashboardTeam) =>
  team.serviceTypeName === null
    ? team.name
    : `${team.name} · ${team.serviceTypeName}`;

const PositionRow = ({
  position,
  addButton,
  getPersonIntentProps,
}: {
  position: PositionCoverage<PeopleDashboardRosterPerson>;
  addButton: ReactElement | null;
  getPersonIntentProps: GetPersonIntentProps;
}) => (
  <li className="flex flex-col gap-x-6 gap-y-1 px-3.5 py-2.5 text-sm @2xl:flex-row">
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
        {describePositionDepth(position)}
      </span>
    </div>
    <div className="flex min-w-0 flex-1 items-start gap-4">
      <ul className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1">
        {position.people.map((entry) => (
          <li key={entry.person.id}>
            <HoverLabel
              label={
                position.depth === "loading"
                  ? "Loading schedule"
                  : describePositionPerson(entry)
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
      {addButton === null ? null : (
        <div className="-my-1.5 -mr-2 shrink-0 pointer-coarse:my-0 pointer-coarse:mr-0">
          {addButton}
        </div>
      )}
    </div>
  </li>
);

const matchesPosition = (
  position: PositionCoverage<PeopleDashboardRosterPerson>,
  query: string
) =>
  [position.name, ...position.people.map(({ person }) => person.name)].some(
    (name) => matchesSearchText(query, name)
  );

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
  const positions = useTeamPositionPeople(team.id);
  const { canScheduleTeam } = usePlanControls(team.serviceTypeId);
  const canAdd = useCanSchedule() && canScheduleTeam(team.id);
  const { data } = positions;
  const failure = readFailureOf([positions]);
  const latest = useMemo(() => {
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
  // Someone new to the team shows once their schedule is in, rather than unsettle every row.
  const [lastSettled, setLastSettled] = useState<typeof latest>();
  const isSettled = latest?.every(({ depth }) => depth !== "loading") === true;
  if (isSettled && lastSettled !== latest) {
    setLastSettled(latest);
  }
  const coverage = isSettled ? latest : (lastSettled ?? latest);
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
    <Panel>
      <PanelHeading
        title={teamName(team)}
        summary={settled ? describeTeamCoverage(coverage) : undefined}
      />
      <PanelBody>
        {shown === undefined && failure === null ? (
          <PositionRowsSkeleton />
        ) : null}
        {failure === null ? null : (
          <div className="px-3.5 py-3">
            <InlineRetry label="Couldn’t load positions." failure={failure} />
          </div>
        )}
        {coverage?.length === 0 ? (
          <p className="text-muted-foreground px-3.5 py-3 text-sm">
            This team has no positions.
          </p>
        ) : null}
        <ul className="divide-hairline divide-y empty:hidden">
          {shown?.map((position) => (
            <PositionRow
              key={position.id}
              position={position}
              addButton={
                canAdd &&
                team.serviceTypeId !== null &&
                !position.filledByTags ? (
                  <AddToPosition
                    position={{
                      serviceTypeId: team.serviceTypeId,
                      teamId: team.id,
                      teamName: team.name,
                      positionId: position.id,
                      positionName: position.name,
                    }}
                    memberIds={
                      new Set(
                        data?.positions
                          .find(({ id }) => id === position.id)
                          ?.people.map(({ personId }) => personId)
                      )
                    }
                  />
                ) : null
              }
              getPersonIntentProps={getPersonIntentProps}
            />
          ))}
        </ul>
      </PanelBody>
    </Panel>
  );
};

/** How many people each position can count on, and where one absence leaves nobody. */
export const PeopleCoverageView = ({
  dashboard,
  teamIds,
  query,
  noMatches,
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
  /** Shown when the search leaves nothing. */
  noMatches: ReactElement;
  todayKey: string;
  isLoadingSample: boolean;
  canLoadMore: boolean;
  onLoadMore: () => void;
  onChooseTeam: (teamId: string) => void;
  getPersonIntentProps: GetPersonIntentProps;
}) => {
  if (dashboard === undefined) {
    return <CoverageViewSkeleton />;
  }
  if (teamIds === null) {
    const normalizedQuery = query.trim().toLowerCase();
    const namedIds = new Set(
      dashboard.scopeRows.flatMap(({ person }) =>
        matchesSearchText(normalizedQuery, person.name) ? [person.id] : []
      )
    );
    const matches = dashboard.teams.filter(
      (team) =>
        matchesSearchText(normalizedQuery, teamName(team)) ||
        team.personIds.some((id) => namedIds.has(id))
    );
    return normalizedQuery !== "" && matches.length === 0 ? (
      noMatches
    ) : (
      <div className="flex flex-col gap-3">
        <p className="text-muted-foreground text-sm">Choose a team.</p>
        <ItemList>
          {matches.map((team) => (
            <Item
              key={team.id}
              size="flush"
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
      <div className="flex flex-col gap-3">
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
        {/* A team with no matching position shows nothing, so this is alone when none has one. */}
        {query === "" ? null : (
          <div className="hidden only:block">{noMatches}</div>
        )}
      </div>
    </div>
  );
};
