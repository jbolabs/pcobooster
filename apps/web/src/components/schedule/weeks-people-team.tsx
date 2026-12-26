import { weekConflicts } from "@pcobooster/client/team-away";
import type { AwayMember } from "@pcobooster/client/team-away";
import type {
  PeopleDashboardActivity,
  TeamPositions,
} from "@pcobooster/contracts/http/people-schemas";
import type { PlanControls } from "@pcobooster/planning-center-models/access";
import { passedPreferences } from "@pcobooster/planning-center-models/passed-preferences";
import type { ServingWeek } from "@pcobooster/planning-center-models/passed-preferences";
import {
  openingsFor,
  positionIdsOf,
} from "@pcobooster/planning-center-models/person-openings";
import { rosterConflictLabel } from "@pcobooster/planning-center-models/roster-conflicts";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import {
  buildWeeksPeople,
  keepOrder,
} from "@pcobooster/planning-center-models/weeks-people";
import type {
  WeekAssignment,
  WeekPerson,
  WeekPersonCell,
} from "@pcobooster/planning-center-models/weeks-people";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";

import { TirednessScore } from "@/components/people/tiredness-score";
import { getPlanPersonStatusValue } from "@/components/schedule/plan-person-status";
import { RosterConflictLine } from "@/components/schedule/roster-conflict-line";
import { ScheduleStatusDot } from "@/components/schedule/status-dot";
import {
  DraggablePerson,
  PersonWeekDrop,
} from "@/components/schedule/weeks-drag";
import { WeeksPersonMenu } from "@/components/schedule/weeks-person-menu";
import { WeeksSchedulePerson } from "@/components/schedule/weeks-schedule-person";
import {
  MissingWeekCell,
  positionColumnClassName,
  weekColumnClassName,
} from "@/components/schedule/weeks-skeletons";
import { WeeksTeamHeading } from "@/components/schedule/weeks-team-heading";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Item } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import {
  usePlanControls,
  useSectionAccess,
} from "@/hooks/use-planning-center-access";
import { useTeamAway } from "@/hooks/use-team-away";
import { teamPositionPeopleQueryOptions } from "@/hooks/use-team-position-people";
import { useTeamTiredness } from "@/hooks/use-team-tiredness";
import type { WeekPlan } from "@/hooks/use-weeks";
import { isWaiting } from "@/lib/is-waiting";
import { ReplayMask } from "@/lib/replay-mask";

const NO_MEMBERS: readonly WeekPerson[] = [];

const PersonName = ({
  person,
  served,
  weekCount,
  passed,
  tirednessDays,
}: {
  person: WeekPerson;
  served: number;
  weekCount: number;
  /** What they asked for that these weeks go against. */
  passed: readonly string[];
  /** The days behind how tired they are: null while read, undefined when they can't be. */
  tirednessDays: PeopleDashboardActivity["tirednessDays"] | null | undefined;
}) => {
  const { people: canSeePeople } = useSectionAccess();
  return (
    <span className="flex min-h-10 items-center gap-2">
      <Avatar size="sm" className="shrink-0 max-md:hidden">
        <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
        <AvatarFallback>{person.initials}</AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium max-md:line-clamp-2 md:truncate">
          {canSeePeople ? (
            <Link to="/people/$personId" params={{ personId: person.id }}>
              <ReplayMask>{person.name}</ReplayMask>
            </Link>
          ) : (
            <ReplayMask>{person.name}</ReplayMask>
          )}
        </span>
        <span className="flex flex-wrap items-baseline gap-x-2 text-xs font-normal whitespace-nowrap">
          <span className="text-muted-foreground tabular-nums">
            {served} of {weekCount}
          </span>
          {tirednessDays === null ? (
            <Skeleton variant="text" className="h-3 w-12" />
          ) : null}
          {tirednessDays === null || tirednessDays === undefined ? null : (
            <TirednessScore days={tirednessDays} />
          )}
        </span>
        {passed.map((preference) => (
          <span
            key={preference}
            className="text-status-scheduled text-xs font-normal"
          >
            {preference}
          </span>
        ))}
      </span>
    </span>
  );
};

const Assignment = ({
  serviceTypeId,
  week,
  assignment: { onTeam, person, position, teamName },
  conflict,
  canSchedule,
}: {
  serviceTypeId: string;
  week: WeekPlan;
  assignment: WeekAssignment;
  conflict: RosterConflict | undefined;
  canSchedule: boolean;
}) => {
  const labelId = useId();
  const content = (
    <>
      <ScheduleStatusDot
        status={getPlanPersonStatusValue(person)}
        className="size-2"
      />
      <span id={labelId} className="flex min-w-0 flex-col">
        <span className="truncate text-sm">
          {position.name}
          {onTeam ? null : (
            <span className="text-muted-foreground">, {teamName}</span>
          )}
        </span>
        <RosterConflictLine conflict={conflict} />
      </span>
    </>
  );
  if (!canSchedule) {
    return <Item size="row">{content}</Item>;
  }
  return (
    <WeeksPersonMenu
      serviceTypeId={serviceTypeId}
      planId={week.plan.id}
      dateKey={week.dateKey}
      position={position}
      person={person}
      trigger={
        <Item
          size="row"
          render={<button type="button" aria-labelledby={labelId} />}
        >
          {content}
        </Item>
      }
    />
  );
};

const PersonCell = ({
  serviceTypeId,
  teamId,
  week,
  person,
  cell: { assignments, declined },
  conflict,
  away,
  awayIds,
  positionIds,
  times,
  canScheduleTeam,
}: {
  serviceTypeId: string;
  teamId: string;
  week: WeekPlan;
  person: WeekPerson;
  cell: WeekPersonCell;
  conflict: RosterConflict | undefined;
  away: AwayMember["away"] | undefined;
  /** Everyone on the team who is away that week; undefined until that is known. */
  awayIds: ReadonlySet<string> | undefined;
  /** The team's positions they are on the roster for; empty until who is away is known. */
  positionIds: ReadonlySet<string>;
  /** The plan's times; undefined until who is away is known. */
  times: readonly PlanTime[] | undefined;
  canScheduleTeam: PlanControls["canScheduleTeam"];
}) => {
  if (week.groups === undefined) {
    return <MissingWeekCell failed={week.failed} />;
  }
  const openings =
    away === undefined && !declined
      ? openingsFor(week.groups, person.id, positionIds)
      : [];
  const content = (
    <div className="flex flex-col gap-0.5">
      {assignments.map((assignment) => {
        const { onTeam, position, person: scheduled } = assignment;
        const canSchedule = canScheduleTeam(position.teamId);
        const row = (
          <Assignment
            key={scheduled.planPersonId}
            serviceTypeId={serviceTypeId}
            week={week}
            assignment={assignment}
            conflict={conflict}
            canSchedule={canSchedule}
          />
        );
        // Another team's week is dragged in that team's own rows.
        return onTeam && canSchedule ? (
          <DraggablePerson
            key={scheduled.planPersonId}
            spot={{ week, position, awayIds }}
            person={scheduled}
          >
            {row}
          </DraggablePerson>
        ) : (
          row
        );
      })}
      {declined ? (
        <span className="text-status-declined flex min-h-10 items-center px-1.5 text-sm">
          Declined
        </span>
      ) : null}
      {away === undefined || declined || assignments.length > 0 ? null : (
        <span className="text-muted-foreground flex min-h-10 items-center px-1.5 text-sm">
          {away.hours === null
            ? "Away"
            : rosterConflictLabel({ away, sameTime: [] })}
        </span>
      )}
      {openings.length === 0 ? null : (
        <WeeksSchedulePerson
          serviceTypeId={serviceTypeId}
          week={week}
          person={person}
          openings={openings}
          times={times}
        />
      )}
    </div>
  );
  // Someone who turned a week down isn't asked for it again by a drop.
  return canScheduleTeam(teamId) && !declined ? (
    <PersonWeekDrop
      teamId={teamId}
      target={{ week, person, assignments, positionIds, awayIds }}
    >
      {content}
    </PersonWeekDrop>
  ) : (
    content
  );
};

/** The weeks someone serves, with what they asked for in this team's positions. */
const servingWeeks = (
  personId: string,
  weeks: readonly WeekPlan[],
  cells: readonly WeekPersonCell[],
  team: TeamPositions | undefined
): ServingWeek[] =>
  weeks.flatMap(({ plan, dateKey }, index) => {
    const assignments = cells[index]?.assignments ?? [];
    return assignments.length === 0
      ? []
      : [
          {
            planId: plan.id,
            date: new Date(dateKey),
            preferences: assignments.flatMap(({ position }) =>
              (
                team?.positions.find(({ id }) => id === position.id)?.people ??
                []
              ).flatMap((member) =>
                member.personId === personId
                  ? [
                      {
                        schedulePreference: member.schedulePreference ?? null,
                        preferredWeeks: member.preferredWeeks ?? [],
                      },
                    ]
                  : []
              )
            ),
          },
        ];
  });

/** One team's people, with where each serves every week, who is away, and how often they serve. */
export const WeeksPeopleTeam = ({
  serviceTypeId,
  teamId,
  teamName,
  weeks,
  folded,
  onFold,
}: {
  serviceTypeId: string;
  teamId: string;
  teamName: string;
  weeks: readonly WeekPlan[];
  folded: boolean;
  /** Folds the team or opens it again; absent while it has to stay open. */
  onFold: (() => void) | undefined;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const { canScheduleTeam } = usePlanControls(serviceTypeId);
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLTableCellElement>();
  const query = useTeamAway({
    serviceTypeId,
    teamId,
    weeks,
    onScreen: beenOnScreen && !folded,
  });
  // Only whoever schedules this team is offered its open positions. Who can take what waits for who is away, so nobody is offered a week they can't make.
  const positions = useQuery({
    ...teamPositionPeopleQueryOptions(teamId),
    enabled:
      !folded &&
      canScheduleTeam(teamId) &&
      query.data !== undefined &&
      query.data !== null,
  });
  const tiredness = useTeamTiredness(
    query.data?.members ?? NO_MEMBERS,
    !folded && positions.data !== undefined
  );
  // Its place is held, so rows don't move under a finger as scores arrive.
  const tirednessWaits =
    isWaiting(query) || isWaiting(positions) || tiredness.isPending;
  const conflicts = weeks.map((week) =>
    weekConflicts(query.data, week, orgTimeZone)
  );
  const away = weeks.map(
    ({ plan }) =>
      new Map(
        query.data?.byPlanId
          .get(plan.id)
          ?.map((member) => [member.person.id, member.away])
      )
  );
  const awayIds = weeks.map(({ plan }) => {
    const members = query.data?.byPlanId.get(plan.id);
    return members === undefined
      ? undefined
      : new Set(members.map(({ person }) => person.id));
  });
  const [order, setOrder] = useState<readonly string[] | null>(null);
  const rows = keepOrder(
    buildWeeksPeople(
      teamId,
      weeks.map(({ groups }) => groups),
      query.data?.members ?? NO_MEMBERS
    ),
    order
  );
  if (
    order === null &&
    query.data !== undefined &&
    weeks.every(({ groups }) => groups !== undefined)
  ) {
    setOrder(rows.map(({ person }) => person.id));
  }
  return (
    <tbody>
      <WeeksTeamHeading
        ref={ref}
        serviceTypeId={serviceTypeId}
        teamId={teamId}
        teamName={teamName}
        weeks={weeks}
        folded={folded}
        onFold={onFold}
        query={query}
        openingsQuery={positions}
      />
      {(folded ? [] : rows).map(({ person, served, cells }) => {
        const positionIds = new Set(
          !canScheduleTeam(teamId) ||
            query.data === undefined ||
            query.data === null
            ? []
            : positionIdsOf(positions.data?.positions ?? [], person.id)
        );
        return (
          <tr key={person.id}>
            <th
              scope="row"
              className={`${positionColumnClassName} bg-card border-border/60 max-w-28 border-t py-1 md:max-w-44`}
            >
              <PersonName
                person={person}
                served={served}
                weekCount={weeks.length}
                passed={passedPreferences(
                  servingWeeks(person.id, weeks, cells, positions.data),
                  orgTimeZone
                )}
                tirednessDays={
                  tiredness.daysById.get(person.id) ??
                  (tirednessWaits ? null : undefined)
                }
              />
            </th>
            {weeks.map((week, index) => {
              const cell = cells[index];
              return (
                <td
                  key={week.plan.id}
                  className={`${weekColumnClassName} border-border/60 border-t py-1`}
                >
                  {cell === undefined ? null : (
                    <PersonCell
                      serviceTypeId={serviceTypeId}
                      teamId={teamId}
                      week={week}
                      person={person}
                      cell={cell}
                      positionIds={positionIds}
                      conflict={conflicts[index]?.get(person.id)}
                      away={away[index]?.get(person.id)}
                      awayIds={awayIds[index]}
                      canScheduleTeam={canScheduleTeam}
                      times={query.data?.timesByPlanId.get(week.plan.id)}
                    />
                  )}
                </td>
              );
            })}
          </tr>
        );
      })}
    </tbody>
  );
};
