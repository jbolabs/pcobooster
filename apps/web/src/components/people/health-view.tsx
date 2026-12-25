import type {
  PeopleDashboardPerson,
  PeopleDashboardRosterPerson,
} from "@pcobooster/contracts/http/people-schemas";
import type { NewVolunteer } from "@pcobooster/planning-center-models/new-volunteers";

import { NoResultsNotice } from "@/components/no-results-notice";
import { PackedColumns } from "@/components/packed-columns";
import { NewVolunteerList } from "@/components/people/new-volunteers";
import {
  COLLAPSED_ROWS,
  TeamCheckIns,
  TeamDueList,
  WaitingOnReplyList,
} from "@/components/people/team-attention";
import type { ListProgress } from "@/components/people/team-attention";
import { TeamHealthSummary } from "@/components/people/team-health-summary";
import { TeamRoster } from "@/components/people/team-roster";
import { Button } from "@/components/ui/button";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { noSchedulesLoaded } from "@/lib/people-dashboard";
import type {
  PeopleDashboardCoverage,
  PeopleDashboardRow,
} from "@/lib/people-dashboard";
import type { PersonSignal, TeamHealth } from "@/lib/team-health";

interface PersonCallbacks {
  getPersonIntentProps: GetIntentPrefetchProps<PeopleDashboardRosterPerson>;
}

const peopleCount = (count: number) =>
  `${count} ${count === 1 ? "person" : "people"}`;

interface PeopleHealthViewProps extends PersonCallbacks {
  health: TeamHealth;
  newVolunteers: readonly NewVolunteer<PeopleDashboardPerson>[];
  scopeLabel: string;
  coverage: PeopleDashboardCoverage | undefined;
  /** The scope's first people, shown when there is no search. */
  sampleRows: readonly PeopleDashboardRow[];
  isRosterLoading: boolean;
  /** Activity is still loading for the sample. */
  isLoadingSample: boolean;
  canLoadMore: boolean;
  onLoadMore: () => void;
  search: {
    active: boolean;
    rows: readonly PeopleDashboardRow[];
    /** Signals for every loaded match, including people beyond the sample. */
    signalsById: ReadonlyMap<string, readonly PersonSignal[]>;
    unrequestedMatchCount: number;
    onLoadMoreMatches: () => void;
  };
}

/** How far the lists have loaded; "failed" when every schedule did, which leaves nothing to say. */
const listProgressOf = (
  coverage: PeopleDashboardCoverage | undefined,
  isRosterLoading: boolean,
  isLoadingSample: boolean
): ListProgress | "failed" => {
  if (isRosterLoading) {
    return "loading";
  }
  if (coverage === undefined) {
    return isLoadingSample ? "loading" : "complete";
  }
  if (noSchedulesLoaded(coverage)) {
    return isLoadingSample ? "loading" : "failed";
  }
  return isLoadingSample ||
    coverage.loadedPeopleCount < coverage.samplePeopleCount
    ? "partial"
    : "complete";
};

/** A leader's view of their team: overall health, who to reach out to, who to schedule. */
export const PeopleHealthView = ({
  health,
  newVolunteers,
  scopeLabel,
  coverage,
  sampleRows,
  isRosterLoading,
  isLoadingSample,
  canLoadMore,
  onLoadMore,
  search,
  getPersonIntentProps,
}: PeopleHealthViewProps) => {
  const callbacks = { getPersonIntentProps };
  const { onLoadMoreMatches } = search;
  if (search.active) {
    return (
      <>
        <TeamRoster
          rows={search.rows}
          signalsById={search.signalsById}
          isLoading={isRosterLoading}
          empty="No people match this search."
          footer={
            search.rows.length === 0 ? undefined : (
              <>
                <span>
                  {search.rows.length === 1
                    ? "1 match"
                    : `${search.rows.length} matches`}
                  {search.unrequestedMatchCount > 0
                    ? `, ${search.unrequestedMatchCount} not loaded yet`
                    : null}
                </span>
                {search.unrequestedMatchCount > 0 ? (
                  <Button variant="link" size="xs" onClick={onLoadMoreMatches}>
                    Load more
                  </Button>
                ) : null}
              </>
            )
          }
          {...callbacks}
        />
        {search.rows.length === 0 && !isRosterLoading ? (
          <NoResultsNotice />
        ) : null}
      </>
    );
  }

  const progress = listProgressOf(coverage, isRosterLoading, isLoadingSample);
  const sampled =
    coverage !== undefined &&
    coverage.samplePeopleCount < coverage.scopePeopleCount;

  // New people are listed on their own, with a date to start on.
  const newIds = new Set(newVolunteers.map(({ member }) => member.id));
  const due = health.dueForSlot.filter(({ member }) => !newIds.has(member.id));

  // Lists keep their columns while people are still arriving, then settle once.
  const listRows = (entries: readonly unknown[]) =>
    progress === "complete" ? Math.min(entries.length, COLLAPSED_ROWS) : 3;

  return (
    <div className="flex shrink-0 flex-col gap-3">
      {progress === "failed" ? null : (
        <>
          <TeamHealthSummary
            health={health}
            scopeLabel={scopeLabel}
            coverage={coverage}
            isLoadingActivity={isRosterLoading || isLoadingSample}
            canLoadMore={canLoadMore}
            onLoadMore={onLoadMore}
          />
          <PackedColumns
            cards={[
              {
                key: "waiting",
                rows: listRows(health.waitingOnReply),
                card: (
                  <WaitingOnReplyList
                    entries={health.waitingOnReply}
                    progress={progress}
                    {...callbacks}
                  />
                ),
              },
              {
                key: "check-ins",
                rows: listRows(health.checkIns),
                card: (
                  <TeamCheckIns
                    entries={health.checkIns}
                    progress={progress}
                    {...callbacks}
                  />
                ),
              },
              {
                key: "due",
                rows: listRows(due),
                card: (
                  <TeamDueList
                    entries={due}
                    progress={progress}
                    {...callbacks}
                  />
                ),
              },
              ...(newVolunteers.length === 0
                ? []
                : [
                    {
                      key: "new",
                      rows: listRows(newVolunteers),
                      card: (
                        <NewVolunteerList
                          entries={newVolunteers}
                          {...callbacks}
                        />
                      ),
                    },
                  ]),
            ]}
          />
        </>
      )}
      <TeamRoster
        rows={sampleRows}
        signalsById={health.signalsById}
        isLoading={isRosterLoading}
        empty="No one is on these teams."
        footer={
          sampled ? (
            <>
              <span>
                The first {coverage.samplePeopleCount} of{" "}
                {peopleCount(coverage.scopePeopleCount)}, by last name
              </span>
              {canLoadMore ? (
                <Button variant="link" size="xs" onClick={onLoadMore}>
                  Load more
                </Button>
              ) : null}
            </>
          ) : undefined
        }
        {...callbacks}
      />
    </div>
  );
};
