import { weekConflicts } from "@pcobooster/client/team-away";
import type { AwayMember } from "@pcobooster/client/team-away";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type {
  FilledPositionPerson,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import { countWeek } from "@pcobooster/planning-center-models/weeks-grid";
import { cn } from "cn";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import type { Ref } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { ReplacePersonDialog } from "@/components/schedule/replace-person-dialog";
import { TradeWeeks } from "@/components/schedule/trade-weeks-dialog";
import { WeekCountsLine } from "@/components/schedule/week-counts";
import {
  positionColumnWidth,
  weekColumnWidth,
} from "@/components/schedule/weeks-skeletons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Item } from "@/components/ui/item";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import type { useTeamAway } from "@/hooks/use-team-away";
import type { useTeamPositionPeople } from "@/hooks/use-team-position-people";
import type { WeekPlan } from "@/hooks/use-weeks";
import { isWaiting } from "@/lib/is-waiting";
import { listNames } from "@/lib/list-names";
import { loadFailureOf } from "@/lib/load-failure";
import { ReplayMask } from "@/lib/replay-mask";
import { canReplaceOn } from "@/lib/schedule/upcoming";

// Opaque, so nothing shows through the name while the weeks scroll under it.
const headingClassName =
  "bg-card from-muted/40 to-muted/40 border-border/60 border-t bg-linear-to-r";

/** Someone away on a day they are on the team for. */
interface AwaySpot {
  readonly position: TeamPosition;
  readonly person: FilledPositionPerson;
}

const AwayPeople = ({
  serviceTypeId,
  teamId,
  teamName,
  week,
  people,
  conflictIds,
}: {
  serviceTypeId: string;
  teamId: string;
  teamName: string;
  week: WeekPlan;
  people: readonly AwayMember[];
  /** Those who are scheduled then. */
  conflictIds: ReadonlySet<string>;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const { canScheduleTeam } = usePlanControls(serviceTypeId);
  const [open, setOpen] = useState(false);
  const [replacing, setReplacing] = useState<AwaySpot | null>(null);
  const [isReplacing, setIsReplacing] = useState(false);
  const { plan, dateKey, groups = [] } = week;
  const date = formatCalendarDateLabel(
    new Date(dateKey),
    orgTimeZone,
    "weekdayMonthDay"
  );
  const spotsOf = (personId: string): AwaySpot[] =>
    conflictIds.has(personId)
      ? groups.flatMap((group) =>
          group.teamId === teamId
            ? group.positions.flatMap((position) =>
                (position.filledPeople ?? []).flatMap((person) =>
                  person.personId === personId ? [{ position, person }] : []
                )
              )
            : []
        )
      : [];
  const rows = people
    .map((member) => {
      const spots = spotsOf(member.person.id);
      return {
        ...member,
        spots,
        // Once one of two is given away, the other is offered.
        replaceable: canScheduleTeam(teamId)
          ? spots.find(
              ({ position, person: { planPersonId } }) =>
                isSavedPlanPersonId(planPersonId) &&
                canReplaceOn({ dateKey, position })
            )
          : undefined,
      };
    })
    .toSorted(
      (a, b) => Number(b.spots.length > 0) - Number(a.spots.length > 0)
    );
  const scheduled = rows.filter(({ spots }) => spots.length > 0).length;
  return (
    <>
      <ResponsivePopover open={open} onOpenChange={setOpen}>
        <ResponsivePopoverTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-label={`${teamName}, ${date}: ${people.length} away${scheduled === 0 ? "" : `, ${scheduled} of them scheduled`}`}
            />
          }
        >
          <span
            className={cn(
              "font-normal",
              scheduled === 0
                ? "text-muted-foreground"
                : "text-status-scheduled"
            )}
          >
            {people.length} away
          </span>
        </ResponsivePopoverTrigger>
        <ResponsivePopoverContent
          title={`Away ${date}`}
          showTitle
          align="start"
          className="w-72"
        >
          <ul className="flex max-h-80 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
            {rows.map(({ person, away, spots, replaceable }) => (
              <li key={person.id} className="flex items-center gap-2">
                <Avatar size="sm" className="shrink-0">
                  <AvatarImage
                    src={person.photoThumbnailUrl ?? undefined}
                    alt=""
                  />
                  <AvatarFallback>{person.initials}</AvatarFallback>
                </Avatar>
                <span className="flex min-w-0 flex-1 flex-col text-sm">
                  <span className="truncate">
                    <ReplayMask>{person.name}</ReplayMask>
                  </span>
                  {spots.length === 0 ? null : (
                    <span className="text-status-scheduled text-xs">
                      {listNames(spots.map(({ position }) => position.name))}
                    </span>
                  )}
                  {away.hours === null ? null : (
                    <span className="text-muted-foreground text-xs tabular-nums first-letter:uppercase">
                      {away.hours}
                    </span>
                  )}
                </span>
                {replaceable === undefined ? null : (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      setOpen(false);
                      setReplacing(replaceable);
                      setIsReplacing(true);
                    }}
                  >
                    Replace
                    <span className="sr-only">
                      {" "}
                      <ReplayMask>{person.name}</ReplayMask>
                    </span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </ResponsivePopoverContent>
      </ResponsivePopover>
      {replacing === null ? null : (
        <ReplacePersonDialog
          open={isReplacing}
          onOpenChange={setIsReplacing}
          person={replacing.person}
          seat={{
            serviceTypeId,
            planId: plan.id,
            dateKey,
            position: replacing.position,
          }}
        />
      )}
    </>
  );
};

/** What a folded team still needs each week. */
const FoldedWeeks = ({
  teamId,
  weeks,
}: {
  teamId: string;
  weeks: readonly WeekPlan[];
}) =>
  weeks.map(({ plan, groups = [] }) => (
    <td
      key={plan.id}
      className={`${headingClassName} ${weekColumnWidth} text-muted-foreground px-2.5 text-xs tabular-nums`}
    >
      <WeekCountsLine
        counts={countWeek(groups.filter((group) => group.teamId === teamId))}
      />
    </td>
  ));

/** A team's name, which folds it, with how many of its people are blocked out each week. */
export const WeeksTeamHeading = ({
  ref,
  serviceTypeId,
  teamId,
  teamName,
  weeks,
  folded,
  onFold,
  query,
  openingsQuery,
}: {
  ref: Ref<HTMLTableCellElement>;
  serviceTypeId: string;
  teamId: string;
  teamName: string;
  weeks: readonly WeekPlan[];
  folded: boolean;
  /** Folds the team or opens it again; absent while it has to stay open. */
  onFold: (() => void) | undefined;
  query: ReturnType<typeof useTeamAway>;
  /** Who can take which position, where an empty week offers one. */
  openingsQuery?: ReturnType<typeof useTeamPositionPeople>;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const nameId = useId();
  const awayFailure = loadFailureOf([query]);
  const failure =
    awayFailure ??
    loadFailureOf(openingsQuery === undefined ? [] : [openingsQuery]);
  return (
    <tr>
      <th
        ref={ref}
        scope="rowgroup"
        className={`${headingClassName} ${positionColumnWidth} sticky left-0 z-10 px-3.5 py-2 text-left text-sm font-semibold`}
      >
        <span className="flex flex-wrap items-center justify-between gap-x-1">
          {onFold === undefined ? (
            teamName
          ) : (
            <Item
              size="row"
              // The chevron sits in the margin, so the name lines up with those under it.
              className="-my-1 -ml-3.5 w-auto pointer-fine:min-h-8"
              render={
                <button
                  type="button"
                  aria-expanded={!folded}
                  aria-labelledby={nameId}
                />
              }
              onClick={onFold}
            >
              <ChevronDown
                aria-hidden
                className={cn(
                  "text-muted-foreground -mr-2 -ml-1 size-3 shrink-0 opacity-60",
                  folded && "-rotate-90"
                )}
              />
              <span id={nameId}>{teamName}</span>
            </Item>
          )}
          {folded ? null : (
            <TradeWeeks
              serviceTypeId={serviceTypeId}
              teamId={teamId}
              teamName={teamName}
              awayQuery={query}
            />
          )}
        </span>
      </th>
      {folded ? <FoldedWeeks teamId={teamId} weeks={weeks} /> : null}
      {folded || failure !== null
        ? null
        : weeks.map((week) => {
            const { plan } = week;
            const people = query.data?.byPlanId.get(plan.id) ?? [];
            return (
              <td
                key={plan.id}
                className={`${headingClassName} ${weekColumnWidth}`}
              >
                {isWaiting(query) ? (
                  <Skeleton variant="text" className="mx-2.5 h-3 w-10" />
                ) : null}
                {people.length === 0 ? null : (
                  <AwayPeople
                    serviceTypeId={serviceTypeId}
                    teamId={teamId}
                    teamName={teamName}
                    week={week}
                    people={people}
                    conflictIds={
                      new Set(
                        weekConflicts(query.data, week, orgTimeZone).keys()
                      )
                    }
                  />
                )}
              </td>
            );
          })}
      {folded || failure === null ? null : (
        <td colSpan={weeks.length} className={`${headingClassName} px-3`}>
          <InlineRetry
            label={
              awayFailure === null
                ? "Couldn’t check who can serve"
                : "Couldn’t check who’s away"
            }
            failure={failure}
          />
        </td>
      )}
    </tr>
  );
};
