import { rosterConflictLabel } from "@pcobooster/planning-center-models/roster-conflicts";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import { Link } from "@tanstack/react-router";
import { useId } from "react";

import { getPlanPersonStatusValue } from "@/components/schedule/plan-person-status";
import { RosterConflictLine } from "@/components/schedule/roster-conflict-line";
import { ScheduleStatusDot } from "@/components/schedule/status-dot";
import { WeeksPersonMenu } from "@/components/schedule/weeks-person-menu";
import {
  CellSkeleton,
  positionColumnClassName,
  weekColumnClassName,
} from "@/components/schedule/weeks-skeletons";
import { WeeksTeamHeading } from "@/components/schedule/weeks-team-heading";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Item } from "@/components/ui/item";
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useTeamAway, weekConflicts } from "@/hooks/use-team-away";
import type { AwayMember } from "@/hooks/use-team-away";
import type { WeekPlan } from "@/hooks/use-weeks";
import { ReplayMask } from "@/lib/replay-mask";
import { buildWeeksPeople } from "@/lib/schedule/weeks-people";
import type {
  WeekAssignment,
  WeekPerson,
  WeekPersonCell,
} from "@/lib/schedule/weeks-people";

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
}: {
  serviceTypeId: string;
  planId: string;
  assignment: WeekAssignment;
  conflict: RosterConflict | undefined;
}) => {
  const labelId = useId();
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
        </Item>
      }
    />
  );
};

const PersonCell = ({
  serviceTypeId,
  week,
  cell: { assignments, declined },
  conflict,
  away,
}: {
  serviceTypeId: string;
  week: WeekPlan;
  cell: WeekPersonCell;
  conflict: RosterConflict | undefined;
  away: AwayMember["away"] | undefined;
}) => {
  if (week.groups === undefined) {
    return <CellSkeleton />;
  }
  return (
    <div className="flex flex-col gap-0.5">
      {assignments.map((assignment) => (
        <Assignment
          key={assignment.person.planPersonId}
          serviceTypeId={serviceTypeId}
          planId={week.plan.id}
          assignment={assignment}
          conflict={conflict}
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
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLTableCellElement>();
  const query = useTeamAway({
    serviceTypeId,
    teamId,
    weeks,
    onScreen: beenOnScreen,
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
  const rows = buildWeeksPeople(
    teamId,
    weeks.map(({ groups }) => groups),
    query.data?.members ?? NO_MEMBERS
  );
  return (
    <tbody>
      <WeeksTeamHeading
        ref={ref}
        teamName={teamName}
        weeks={weeks}
        query={query}
      />
      {rows.map(({ person, served, cells }) => (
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
                    cell={cell}
                    conflict={conflicts[index]?.get(person.id)}
                    away={away[index]?.get(person.id)}
                  />
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </tbody>
  );
};
