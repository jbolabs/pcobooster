import type {
  PeopleDashboardPerson,
  PeopleDashboardRosterPerson,
  PeopleDashboardTeam,
} from "@pcobooster/contracts/http/people-schemas";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useCallback, useDeferredValue, useMemo } from "react";

import { LoadErrorPage } from "@/components/load-error";
import { PageShell } from "@/components/page-shell";
import { PeopleCoverageView } from "@/components/people/coverage-view";
import {
  CoverageNote,
  PeopleDashboardProgress,
} from "@/components/people/dashboard-progress";
import { PeopleHealthView } from "@/components/people/health-view";
import { MonthView } from "@/components/people/month-view";
import { NoPeopleFound } from "@/components/people/no-people-found";
import {
  MonthViewSkeleton,
  PeopleTitle,
} from "@/components/people/people-skeletons";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { LoadingBar } from "@/components/ui/loading-bar";
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useKeptState } from "@/hooks/use-kept-state";
import { useListHotkeys } from "@/hooks/use-list-hotkeys";
import { useNewVolunteers } from "@/hooks/use-new-volunteers";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePagePrefetch } from "@/hooks/use-page-prefetch";
import { usePeopleDashboard } from "@/hooks/use-people-dashboard";
import { currentDate } from "@/lib/clock";
import { pageSearchProps } from "@/lib/list-navigation";
import {
  parsePeopleDashboardScope,
  parsePeopleDashboardView,
  scopeTeamIds,
  teamScope,
  noSchedulesLoaded,
} from "@/lib/people-dashboard";
import type {
  PeopleDashboardScope,
  PeopleDashboardView,
} from "@/lib/people-dashboard";
import { computePersonSignals, computeTeamHealth } from "@/lib/team-health";

const EMPTY_MEMBERS: PeopleDashboardPerson[] = [];
const EMPTY_TEAMS: PeopleDashboardTeam[] = [];
const EMPTY_TEAM_IDS: string[] = [];
const NO_SIGNALS = new Map();
const OTHER_SERVICE_TYPE = "Other teams";

const teamLabel = (team: PeopleDashboardTeam) =>
  team.serviceTypeName === null
    ? team.name
    : `${team.name} · ${team.serviceTypeName}`;

const describeScope = (
  scope: PeopleDashboardScope,
  teams: readonly PeopleDashboardTeam[],
  ledTeamIds: readonly string[]
) => {
  const teamIds = scopeTeamIds(scope, ledTeamIds);
  if (teamIds === null) {
    return "All teams";
  }
  const [onlyTeamId] = teamIds;
  const onlyTeam =
    teamIds.length === 1
      ? teams.find((team) => team.id === onlyTeamId)
      : undefined;
  if (onlyTeam !== undefined) {
    return teamLabel(onlyTeam);
  }
  return "Teams you lead";
};

/** Teams grouped by service type, in roster order within each group. */
const groupTeams = (teams: readonly PeopleDashboardTeam[]) => {
  const groups = new Map<string, PeopleDashboardTeam[]>();
  for (const team of teams) {
    const key = team.serviceTypeName ?? OTHER_SERVICE_TYPE;
    const group = groups.get(key) ?? [];
    group.push(team);
    groups.set(key, group);
  }
  return [...groups.entries()].toSorted(([a], [b]) => {
    if (a === OTHER_SERVICE_TYPE || b === OTHER_SERVICE_TYPE) {
      return a === OTHER_SERVICE_TYPE ? 1 : -1;
    }
    return a.localeCompare(b);
  });
};

const ScopeSelect = ({
  scope,
  teams,
  ledTeamIds,
  onChange,
}: {
  scope: PeopleDashboardScope;
  teams: readonly PeopleDashboardTeam[];
  ledTeamIds: readonly string[];
  onChange: (scope: PeopleDashboardScope) => void;
}) => {
  const groups = useMemo(() => groupTeams(teams), [teams]);
  return (
    <NativeSelect
      className="w-full"
      aria-label="Choose teams"
      value={scope}
      onChange={(event) => {
        const next = parsePeopleDashboardScope(event.target.value);
        if (next !== null) {
          onChange(next);
        }
      }}
    >
      {ledTeamIds.length > 0 ? (
        <NativeSelectOption value="mine">Teams I lead</NativeSelectOption>
      ) : null}
      <NativeSelectOption value="all">All teams</NativeSelectOption>
      {groups.map(([serviceType, groupTeamsList]) => (
        <NativeSelectOptGroup key={serviceType} label={serviceType}>
          {groupTeamsList.map((team) => (
            <NativeSelectOption key={team.id} value={teamScope(team.id)}>
              {team.name}
            </NativeSelectOption>
          ))}
        </NativeSelectOptGroup>
      ))}
    </NativeSelect>
  );
};

/** Team health and the month for the teams a leader chooses; view and teams live in the URL. */
export const PeoplePage = ({
  view,
  scopeChoice,
}: {
  view: PeopleDashboardView;
  scopeChoice: PeopleDashboardScope | null;
}) => {
  useListHotkeys();
  const [query, setQuery] = useKeptState("people.search", () => "");
  const deferredQuery = useDeferredValue(query);
  const navigate = useNavigate();
  const orgTimeZone = useOrganizationTimeZone();
  const todayKey = formatCalendarDayInTimeZone(currentDate(), orgTimeZone);
  const {
    scope,
    dashboard,
    isRosterLoading,
    rosterError,
    isRetryingRoster,
    retryRoster,
    isFetching,
    isLoadingActivity,
    activityError,
    retryFailed,
    canLoadMore,
    loadMore,
    searchRows,
    unrequestedMatchCount,
    loadMoreMatches,
  } = usePeopleDashboard({ scopeChoice, searchQuery: deferredQuery });
  const members = dashboard?.members ?? EMPTY_MEMBERS;
  const teams = dashboard?.teams ?? EMPTY_TEAMS;
  const ledTeamIds = dashboard?.ledTeamIds ?? EMPTY_TEAM_IDS;
  const scopeLabel = describeScope(scope, teams, ledTeamIds);
  const searching = deferredQuery.trim() !== "";
  const isLoadingSample =
    dashboard?.sampleRows.some((row) => row.loading) ?? isRosterLoading;

  const health = useMemo(
    () => computeTeamHealth(members, teams, todayKey),
    [members, teams, todayKey]
  );
  // Every team at once would read each team's positions, so new people need a narrower scope.
  const scopedTeams = useMemo(() => {
    const teamIds = scopeTeamIds(scope, ledTeamIds);
    const scopedIds = new Set(teamIds);
    return teams.filter((team) => scopedIds.has(team.id));
  }, [ledTeamIds, scope, teams]);
  const newVolunteers = useNewVolunteers({
    teams: scopedTeams,
    members,
    todayKey,
    enabled: view === "health" && !isLoadingSample,
  });
  // Matches beyond the sample load on demand; they carry signals too.
  const searchMembers = useMemo(
    () => searchRows.flatMap(({ member }) => (member === null ? [] : [member])),
    [searchRows]
  );
  const searchSignals = useMemo(
    () =>
      searching
        ? computePersonSignals(
            dashboard?.scopeRows.flatMap(({ member }) =>
              member === null ? [] : [member]
            ) ?? EMPTY_MEMBERS,
            teams,
            todayKey
          )
        : NO_SIGNALS,
    [dashboard, searching, teams, todayKey]
  );

  // View and teams live in the URL, so Back from a person returns to the same place.
  const showView = useCallback(
    (next: PeopleDashboardView) => {
      void navigate({
        to: "/people",
        search: (previous) => ({
          ...previous,
          view: next === "health" ? undefined : next,
        }),
        replace: true,
      });
    },
    [navigate]
  );
  const showScope = useCallback(
    (next: PeopleDashboardScope) => {
      void navigate({
        to: "/people",
        search: (previous) => ({ ...previous, scope: next }),
        replace: true,
      });
    },
    [navigate]
  );

  // A cold person detail can spend a whole call's Planning Center budget (schedules, plan
  // people, and rehearsal times), so hovering or tabbing past a row must not load it.
  const { getIntentProps } = usePagePrefetch();
  const getPersonIntentProps = (person: PeopleDashboardRosterPerson) =>
    getIntentProps({ page: "person", personId: person.id });
  const callbacks = { getPersonIntentProps };

  const nothingFound =
    searching && dashboard !== undefined && searchRows.length === 0;
  const noPeopleFound = (
    <NoPeopleFound
      onSearchAllTeams={
        scope === "all"
          ? null
          : () => {
              showScope("all");
            }
      }
    />
  );

  const renderContent = () => {
    if (rosterError !== null) {
      return (
        <LoadErrorPage
          title="Couldn’t load your teams"
          error={rosterError}
          retrying={isRetryingRoster}
          onRetry={retryRoster}
        />
      );
    }
    if (view !== "coverage" && nothingFound) {
      return noPeopleFound;
    }
    if (view === "health") {
      return (
        <PeopleHealthView
          health={health}
          newVolunteers={newVolunteers}
          scopeLabel={scopeLabel}
          coverage={dashboard?.coverage}
          sampleRows={dashboard?.sampleRows ?? []}
          isRosterLoading={isRosterLoading}
          isLoadingSample={isLoadingSample}
          canLoadMore={canLoadMore}
          onLoadMore={loadMore}
          search={{
            active: searching,
            rows: searchRows,
            signalsById: searchSignals,
            unrequestedMatchCount,
            onLoadMoreMatches: loadMoreMatches,
          }}
          {...callbacks}
        />
      );
    }
    if (
      !searching &&
      dashboard !== undefined &&
      !isLoadingSample &&
      noSchedulesLoaded(dashboard.coverage)
    ) {
      // The notice above says the schedules failed; an empty month would say nobody serves.
      return null;
    }
    if (view === "coverage") {
      return (
        <PeopleCoverageView
          dashboard={dashboard}
          teamIds={scopeTeamIds(scope, ledTeamIds)}
          query={searching ? deferredQuery : ""}
          noMatches={noPeopleFound}
          todayKey={todayKey}
          canLoadMore={canLoadMore}
          isLoadingSample={isLoadingSample}
          onLoadMore={loadMore}
          onChooseTeam={(teamId) => {
            showScope(teamScope(teamId));
          }}
          {...callbacks}
        />
      );
    }
    if (
      dashboard === undefined ||
      (dashboard.coverage.loadedPeopleCount === 0 && isLoadingSample)
    ) {
      return <MonthViewSkeleton />;
    }
    const monthKey = `${dashboard.month.year}-${String(dashboard.month.monthIndex + 1).padStart(2, "0")}`;
    return (
      <MonthView
        people={searching ? searchMembers : members}
        month={dashboard.month}
        today={todayKey.startsWith(monthKey) ? Number(todayKey.slice(8)) : null}
        coverageNote={
          searching ? null : (
            <CoverageNote
              coverage={dashboard.coverage}
              isLoading={isLoadingSample}
              canLoadMore={canLoadMore}
              onLoadMore={loadMore}
            />
          )
        }
        {...callbacks}
      />
    );
  };

  return (
    <PageShell>
      <header className="flex shrink-0 flex-col gap-3">
        <PeopleTitle />
        <div className="grid shrink-0 grid-cols-1 items-center gap-2 md:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_16rem_auto]">
          <Tabs
            className="md:order-last"
            value={view}
            onValueChange={(value) => {
              showView(parsePeopleDashboardView(String(value)));
            }}
          >
            <TabsList className="max-md:w-full">
              <TabsTrigger value="health">Health</TabsTrigger>
              <TabsTrigger value="coverage">Coverage</TabsTrigger>
              <TabsTrigger value="month">Month</TabsTrigger>
            </TabsList>
          </Tabs>
          <InputGroup className="md:max-lg:col-span-2">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              {...pageSearchProps}
              enterKeyHint="search"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
              placeholder="Search people, teams, or roles"
              aria-label="Search people"
            />
          </InputGroup>
          <ScopeSelect
            scope={scope}
            teams={teams}
            ledTeamIds={ledTeamIds}
            onChange={showScope}
          />
        </div>
      </header>

      <LoadingBar
        active={isFetching && rosterError === null}
        className="-my-1.5 shrink-0"
      />

      <PeopleDashboardProgress
        coverage={dashboard?.coverage}
        isLoadingActivity={isLoadingActivity}
        error={activityError}
        retrying={isFetching}
        onRetry={retryFailed}
      />

      <div
        className={rosterError === null ? "shrink-0" : "flex flex-1 flex-col"}
        aria-busy={isRosterLoading}
      >
        {renderContent()}
      </div>
    </PageShell>
  );
};
