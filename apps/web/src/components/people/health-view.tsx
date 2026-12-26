import type {
  PeopleDashboardPerson,
  PeopleDashboardRosterPerson,
} from "@pcobooster/contracts/http/people-schemas";
import { describeNewVolunteer } from "@pcobooster/planning-center-models/new-volunteers";
import type { NewVolunteer } from "@pcobooster/planning-center-models/new-volunteers";
import {
  CalendarClock,
  HeartHandshake,
  MailQuestionMark,
  Sprout,
} from "lucide-react";

import { NoResultsNotice } from "@/components/no-results-notice";
import { ScheduleNewVolunteer } from "@/components/people/new-volunteers";
import { TeamHealthSummary } from "@/components/people/team-health-summary";
import { PeopleTable, TeamRoster } from "@/components/people/team-roster";
import type { RosterRow } from "@/components/people/team-roster";
import { Button } from "@/components/ui/button";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { noSchedulesLoaded } from "@/lib/people-dashboard";
import type {
  PeopleDashboardCoverage,
  PeopleDashboardRow,
} from "@/lib/people-dashboard";
import { formatDayKey, personNotes } from "@/lib/team-health";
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

const NO_SIGNALS: readonly PersonSignal[] = [];

const withNotes = (
  { person, member, loading }: PeopleDashboardRow,
  signalsById: ReadonlyMap<string, readonly PersonSignal[]>
): RosterRow => ({
  person,
  member,
  loading,
  notes:
    member === null
      ? []
      : personNotes(member.rhythm, signalsById.get(person.id) ?? NO_SIGNALS),
});

const newVolunteerRow = (
  volunteer: NewVolunteer<PeopleDashboardPerson>
): RosterRow => {
  const {
    member,
    joinedOn,
    position: { serviceTypeId },
  } = volunteer;
  return {
    person: member,
    member,
    loading: false,
    notes: [
      `${describeNewVolunteer(volunteer)} · Joined ${formatDayKey(joinedOn)}`,
    ],
    action:
      serviceTypeId === null ? undefined : (
        <ScheduleNewVolunteer
          volunteer={volunteer}
          serviceTypeId={serviceTypeId}
        />
      ),
  };
};

/** The lists of people to act on, most urgent first; each person is in the first that fits. */
const followUpLists = (
  health: TeamHealth,
  newVolunteers: readonly NewVolunteer<PeopleDashboardPerson>[]
) => {
  const listed = new Set<string>();
  const unlisted = (rows: readonly RosterRow[]) => {
    const fresh = rows.filter(({ person }) => !listed.has(person.id));
    for (const { person } of fresh) {
      listed.add(person.id);
    }
    return fresh;
  };
  const rowsOf = (
    entries: readonly { member: PeopleDashboardPerson }[]
  ): RosterRow[] =>
    entries.map(({ member }) =>
      withNotes({ person: member, member, loading: false }, health.signalsById)
    );
  const waiting = unlisted(rowsOf(health.waitingOnReply));
  const checkIns = unlisted(rowsOf(health.checkIns));
  // New people get a date to start on, not a reminder that they are due.
  const starting = unlisted(newVolunteers.map(newVolunteerRow));
  const due = unlisted(rowsOf(health.dueForSlot));
  return {
    listed,
    lists: [
      {
        key: "waiting",
        title: "Waiting on a reply",
        icon: <MailQuestionMark />,
        rows: waiting,
      },
      {
        key: "check-in",
        title: "Check in",
        icon: <HeartHandshake />,
        rows: checkIns,
      },
      {
        key: "due",
        title: "Due for a slot",
        icon: <CalendarClock />,
        rows: due,
      },
      {
        key: "new",
        title: "New to the team",
        icon: <Sprout />,
        rows: starting,
      },
    ],
  };
};

/** Lists most teams have, which hold their place while people are still arriving. */
const EXPECTED_LISTS = new Set(["waiting", "check-in"]);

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
          title="Matches"
          rows={search.rows.map((row) => withNotes(row, search.signalsById))}
          detail="notes"
          isLoading={isRosterLoading}
          footer={
            search.unrequestedMatchCount > 0 ? (
              <>
                <span>{search.unrequestedMatchCount} not loaded yet</span>
                <Button variant="link" size="xs" onClick={onLoadMoreMatches}>
                  Load more
                </Button>
              </>
            ) : undefined
          }
          {...callbacks}
        />
        {search.rows.length === 0 && !isRosterLoading ? (
          <NoResultsNotice />
        ) : null}
      </>
    );
  }

  const sampled =
    coverage !== undefined &&
    coverage.samplePeopleCount < coverage.scopePeopleCount;
  const isLoading = isRosterLoading || isLoadingSample;
  // When every schedule failed there is nothing to say about anyone but their name.
  const hasSchedules =
    isLoading || coverage === undefined || !noSchedulesLoaded(coverage);
  const { listed, lists } = followUpLists(health, newVolunteers);
  const everyoneElse = sampleRows.filter(
    ({ person }) => !listed.has(person.id)
  );

  return (
    <div className="flex shrink-0 flex-col gap-3">
      {hasSchedules ? (
        <>
          <TeamHealthSummary
            health={health}
            scopeLabel={scopeLabel}
            coverage={coverage}
            isLoadingActivity={isLoading}
            canLoadMore={canLoadMore}
            onLoadMore={onLoadMore}
          />
          {lists.map(({ key, title, icon, rows }) =>
            rows.length > 0 || (isLoading && EXPECTED_LISTS.has(key)) ? (
              <PeopleTable
                key={key}
                title={title}
                icon={icon}
                rows={rows}
                isLoading={rows.length === 0}
                detail="notes"
                collapsible
                {...callbacks}
              />
            ) : null
          )}
        </>
      ) : null}
      <TeamRoster
        title={listed.size === 0 ? "Everyone" : "Everyone else"}
        rows={everyoneElse.map((row) => withNotes(row, health.signalsById))}
        detail="dates"
        isLoading={isRosterLoading}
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
