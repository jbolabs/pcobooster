import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";

import { InlineRetry } from "@/components/inline-retry";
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
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useTeamAway } from "@/hooks/use-team-away";
import type { AwayMember } from "@/hooks/use-team-away";
import type { WeekPlan } from "@/hooks/use-weeks";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import { ReplayMask } from "@/lib/replay-mask";

const headingClassName = "bg-muted/40 border-border/60 border-t";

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
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLTableCellElement>();
  const query = useTeamAway({
    serviceTypeId,
    teamId,
    weeks,
    onScreen: beenOnScreen,
  });
  const failure = loadFailureOf([query]);
  return (
    <tr>
      <th
        ref={ref}
        scope="rowgroup"
        className={`${headingClassName} ${positionColumnWidth} sticky left-0 z-10 px-3.5 py-2 text-left text-sm font-semibold`}
      >
        {teamName}
      </th>
      {failure === null ? (
        weeks.map(({ plan, dateKey }) => {
          const people = query.data?.get(plan.id) ?? [];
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
          <InlineRetry label="Couldn’t check who’s away" failure={failure} />
        </td>
      )}
    </tr>
  );
};
