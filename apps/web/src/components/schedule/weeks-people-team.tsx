import { weekConflicts } from "@pcobooster/client/team-away";
import type { AwayMember } from "@pcobooster/client/team-away";
import type { PlanControls } from "@pcobooster/planning-center-models/access";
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

import { getPlanPersonStatusValue } from "@/components/schedule/plan-person-status";
import { RosterConflictLine } from "@/components/schedule/roster-conflict-line";
import { ScheduleStatusDot } from "@/components/schedule/status-dot";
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
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { useTeamAway } from "@/hooks/use-team-away";
import { teamPositionPeopleQueryOptions } from "@/hooks/use-team-position-people";
import type { WeekPlan } from "@/hooks/use-weeks";
import { ReplayMask } from "@/lib/replay-mask";

const NO_MEMBERS: readonly WeekPerson[] = [];

const PersonName = ({
  person,
  served,
  weekCount,
}: {
  person: WeekPerson;
  served: number;
  weekCount: number;
}) => {
  const canSeePeople = useFeatureEnabled("people");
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
        <span className="text-muted-foreground text-xs font-normal tabular-nums">
          {served} of {weekCount}
        </span>
      </span>
    </span>
  );
};

const Assignment = ({
  serviceTypeId,
  planId,
  assignment: { onTeam, person, position, teamName },
  conflict,
  canSchedule,
}: {
  serviceTypeId: string;
  planId: string;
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
      planId={planId}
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
  week,
  person,
  cell: { assignments, declined },
  conflict,
  away,
  positionIds,
  times,
  canScheduleTeam,
}: {
  serviceTypeId: string;
  week: WeekPlan;
  person: WeekPerson;
  cell: WeekPersonCell;
  conflict: RosterConflict | undefined;
  away: AwayMember["away"] | undefined;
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
  return (
    <div className="flex flex-col gap-0.5">
      {assignments.map((assignment) => (
        <Assignment
          key={assignment.person.planPersonId}
          serviceTypeId={serviceTypeId}
          planId={week.plan.id}
          assignment={assignment}
          conflict={conflict}
          canSchedule={canScheduleTeam(assignment.position.teamId)}
        />
      ))}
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
};

/** One team's people, with where each serves every week, who is away, and how often they serve. */
export const WeeksPeopleTeam = ({
  serviceTypeId,
  teamId,
  teamName,
  weeks,
}: {
  serviceTypeId: string;
  teamId: string;
  teamName: string;
  weeks: readonly WeekPlan[];
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const { canScheduleTeam } = usePlanControls(serviceTypeId);
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLTableCellElement>();
  const query = useTeamAway({
    serviceTypeId,
    teamId,
    weeks,
    onScreen: beenOnScreen,
  });
  // Only whoever schedules this team is offered its open positions. Who can take what waits for who is away, so nobody is offered a week they can't make.
  const positions = useQuery({
    ...teamPositionPeopleQueryOptions(teamId),
    enabled:
      canScheduleTeam(teamId) &&
      query.data !== undefined &&
      query.data !== null,
  });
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
        teamName={teamName}
        weeks={weeks}
        query={query}
        openingsQuery={positions}
      />
      {rows.map(({ person, served, cells }) => {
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
                      week={week}
                      person={person}
                      cell={cell}
                      positionIds={positionIds}
                      conflict={conflicts[index]?.get(person.id)}
                      away={away[index]?.get(person.id)}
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
