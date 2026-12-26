import type { AwayMember } from "@pcobooster/client/team-away";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { Ref } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { TradeWeeks } from "@/components/schedule/trade-weeks-dialog";
import {
  positionColumnWidth,
  weekColumnWidth,
} from "@/components/schedule/weeks-skeletons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { useTeamAway } from "@/hooks/use-team-away";
import type { useTeamPositionPeople } from "@/hooks/use-team-position-people";
import type { WeekPlan } from "@/hooks/use-weeks";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import { ReplayMask } from "@/lib/replay-mask";

// Opaque, so nothing shows through the name while the weeks scroll under it.
const headingClassName =
  "bg-card from-muted/40 to-muted/40 border-border/60 border-t bg-linear-to-r";

const AwayPeople = ({
  teamName,
  dateKey,
  people,
}: {
  teamName: string;
  dateKey: string;
  people: readonly AwayMember[];
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const date = formatCalendarDateLabel(
    new Date(dateKey),
    orgTimeZone,
    "weekdayMonthDay"
  );
  return (
    <ResponsivePopover>
      <ResponsivePopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label={`${teamName}, ${date}: ${people.length} away`}
          />
        }
      >
        <span className="text-muted-foreground font-normal">
          {people.length} away
        </span>
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title={`Away ${date}`}
        showTitle
        align="start"
        className="w-64"
      >
        <ul className="flex max-h-80 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
          {people.map(({ person, away }) => (
            <li key={person.id} className="flex items-center gap-2">
              <Avatar size="sm" className="shrink-0">
                <AvatarImage
                  src={person.photoThumbnailUrl ?? undefined}
                  alt=""
                />
                <AvatarFallback>{person.initials}</AvatarFallback>
              </Avatar>
              <span className="flex min-w-0 flex-col text-sm">
                <span className="truncate">
                  <ReplayMask>{person.name}</ReplayMask>
                </span>
                {away.hours === null ? null : (
                  <span className="text-muted-foreground text-xs tabular-nums first-letter:uppercase">
                    {away.hours}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};

/** A team's name, with how many of its people are blocked out each week. */
export const WeeksTeamHeading = ({
  ref,
  serviceTypeId,
  teamId,
  teamName,
  weeks,
  query,
  openingsQuery,
}: {
  ref: Ref<HTMLTableCellElement>;
  serviceTypeId: string;
  teamId: string;
  teamName: string;
  weeks: readonly WeekPlan[];
  query: ReturnType<typeof useTeamAway>;
  /** Who can take which position, where an empty week offers one. */
  openingsQuery?: ReturnType<typeof useTeamPositionPeople>;
}) => {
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
        <span className="flex items-center justify-between gap-1">
          <span className="min-w-0 truncate">{teamName}</span>
          <TradeWeeks
            serviceTypeId={serviceTypeId}
            teamId={teamId}
            teamName={teamName}
            awayQuery={query}
          />
        </span>
      </th>
      {failure === null ? (
        weeks.map(({ plan, dateKey }) => {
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
                  teamName={teamName}
                  dateKey={dateKey}
                  people={people}
                />
              )}
            </td>
          );
        })
      ) : (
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
