import type { TeamAway } from "@pcobooster/client/team-away";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import type { FilledPositionPerson } from "@pcobooster/planning-center-models/types";
import { tradeTeam } from "@pcobooster/planning-center-models/week-trades";
import type {
  StayReason,
  TeamTrade,
  TradedWeek,
} from "@pcobooster/planning-center-models/week-trades";
import { useQueryClient } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { ArrowLeftRight } from "lucide-react";
import { use, useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { ShownWeeksContext } from "@/components/schedule/shown-weeks";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { HoverLabel } from "@/components/ui/hover-card";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import { ReplayMask } from "@/lib/replay-mask";
import { tradeTeamWithUndo } from "@/lib/schedule/trade-team";
import { isUpcoming } from "@/lib/schedule/upcoming";

/** Someone on one of the weeks once they are traded. */
interface TradedPerson {
  readonly person: FilledPositionPerson;
  readonly positionName: string;
  /** Why they stay on it; null for someone from the other week. */
  readonly staysFor: StayReason | null;
}

/** Who a week ends up with, in the order its positions are listed. */
const peopleAfter = (
  { changes, staying }: TeamTrade,
  { planId, groups }: TradedWeek
): TradedPerson[] => {
  const order = groups.flatMap(({ positions }) =>
    positions.map(({ id }) => id)
  );
  return [
    ...changes.flatMap(({ from, to }) => {
      if (to.planId === planId) {
        return [{ person: from.person, position: to.position, staysFor: null }];
      }
      return to.person === null
        ? []
        : [{ person: to.person, position: from.position, staysFor: null }];
    }),
    ...staying.flatMap(({ place: { week, person, position }, reason }) =>
      week.planId === planId ? [{ person, position, staysFor: reason }] : []
    ),
  ]
    .toSorted(
      (a, b) => order.indexOf(a.position.id) - order.indexOf(b.position.id)
    )
    .map(({ position, ...rest }) => ({ ...rest, positionName: position.name }));
};

const stayLabel = (
  reason: Exclude<StayReason, "scheduled">,
  otherDate: string
): string => {
  const labels = {
    away: `Stays, away ${otherDate}`,
    declined: `Stays, declined ${otherDate}`,
    full: `Stays, no spot ${otherDate}`,
  };
  return labels[reason];
};

const PeopleAfter = ({
  people,
  otherDate,
}: {
  people: readonly TradedPerson[];
  otherDate: string;
}) =>
  people.length === 0 ? (
    <p className="text-muted-foreground px-1 text-sm">No one</p>
  ) : (
    <ul className="flex flex-col gap-3">
      {people.map(({ person, positionName, staysFor }) => (
        <li key={person.planPersonId} className="flex gap-2 px-1">
          <Avatar size="sm" className="shrink-0">
            <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
            <AvatarFallback>{getInitials(person.name)}</AvatarFallback>
          </Avatar>
          <span className="flex min-w-0 flex-col text-sm">
            <span className="truncate">
              <ReplayMask>{person.name}</ReplayMask>
            </span>
            <span className="text-muted-foreground text-xs">
              {staysFor === "scheduled" ? "On both" : positionName}
            </span>
            {staysFor === null || staysFor === "scheduled" ? null : (
              <span className="text-status-scheduled text-xs">
                {stayLabel(staysFor, otherDate)}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );

interface TradeWeeksProps {
  serviceTypeId: string;
  teamId: string;
  teamName: string;
  awayQuery: UseQueryResult<TeamAway | null>;
}

const NO_ONE: ReadonlySet<string> = new Set();

const TradeWeeksForm = ({
  serviceTypeId,
  teamId,
  teamName,
  awayQuery,
  weeks,
  onClose,
}: TradeWeeksProps & {
  weeks: readonly [TradedWeek, TradedWeek, ...TradedWeek[]];
  onClose: () => void;
}) => {
  const queryClient = useQueryClient();
  const timeZone = useOrganizationTimeZone();
  const [chosen, setChosen] = useState({
    first: weeks[0].planId,
    second: weeks[1].planId,
  });
  const weekOf = (planId: string, fallback: TradedWeek): TradedWeek => {
    const week = weeks.find((other) => other.planId === planId) ?? fallback;
    const away = awayQuery.data?.byPlanId.get(week.planId);
    return {
      ...week,
      awayIds:
        away === undefined
          ? NO_ONE
          : new Set(away.map(({ person }) => person.id)),
    };
  };
  const first = weekOf(chosen.first, weeks[0]);
  const second = weekOf(chosen.second, weeks[1]);
  const trade = tradeTeam(teamId, first, second);
  const dateOf = (
    { dateKey }: TradedWeek,
    style: "monthDay" | "weekdayMonthDay" = "monthDay"
  ) => formatCalendarDateLabel(new Date(dateKey), timeZone, style);
  const canSave =
    !isWaiting(awayQuery) &&
    trade.changes.length > 0 &&
    trade.changes.every(
      ({ from, to }) =>
        isSavedPlanPersonId(from.person.planPersonId) &&
        (to.person === null || isSavedPlanPersonId(to.person.planPersonId))
    );
  const failure = loadFailureOf([awayQuery]);
  const sides = [
    { key: "first", label: "First week", week: first, other: second },
    { key: "second", label: "Second week", week: second, other: first },
  ] as const;
  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSave) {
          return;
        }
        void tradeTeamWithUndo(queryClient, serviceTypeId, trade.changes, {
          team: teamName,
          first: dateOf(first),
          second: dateOf(second),
        });
        onClose();
      }}
    >
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>Trade weeks</ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          {teamName}. Everyone who moves gets a new request.
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      {failure === null ? null : (
        <InlineRetry label="Couldn’t check who’s away." failure={failure} />
      )}
      <div className="-m-1 grid min-h-0 grid-cols-2 gap-x-3 overflow-y-auto overscroll-contain p-1 max-md:mx-0 max-md:px-4">
        {sides.map(({ key, label, week, other }) => (
          <div key={key} className="flex min-w-0 flex-col gap-4">
            <NativeSelect
              aria-label={label}
              className="w-full"
              value={week.planId}
              onChange={(event) => {
                const { value } = event.target;
                // Choosing the other side's week turns the two around.
                setChosen(
                  value === other.planId
                    ? { first: second.planId, second: first.planId }
                    : {
                        first: first.planId,
                        second: second.planId,
                        [key]: value,
                      }
                );
              }}
            >
              {weeks.map((option) => (
                <NativeSelectOption key={option.planId} value={option.planId}>
                  {dateOf(option, "weekdayMonthDay")}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <PeopleAfter
              people={peopleAfter(trade, week)}
              otherDate={dateOf(other)}
            />
          </div>
        ))}
      </div>
      <ResponsiveDialogFooter>
        <Button type="submit" disabled={!canSave}>
          Trade weeks
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
};

/** Has a team’s people on two of the weeks shown take each other’s dates. */
export const TradeWeeks = (props: TradeWeeksProps) => {
  const [open, setOpen] = useState(false);
  const { canScheduleTeam } = usePlanControls(props.serviceTypeId);
  const weeks = use(ShownWeeksContext).flatMap(
    ({ plan, dateKey, groups }): TradedWeek[] =>
      groups !== undefined && isUpcoming(dateKey)
        ? [{ planId: plan.id, dateKey, groups, awayIds: NO_ONE }]
        : []
  );
  const [first, second, ...rest] = weeks;
  if (
    !canScheduleTeam(props.teamId) ||
    first === undefined ||
    second === undefined
  ) {
    return null;
  }
  return (
    <>
      <HoverLabel
        label="Trade weeks"
        trigger={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Trade weeks, ${props.teamName}`}
            onClick={() => {
              setOpen(true);
            }}
          />
        }
      >
        <ArrowLeftRight />
      </HoverLabel>
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent desktopClassName="sm:max-w-lg">
          {open ? (
            <TradeWeeksForm
              {...props}
              weeks={[first, second, ...rest]}
              onClose={() => {
                setOpen(false);
              }}
            />
          ) : null}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
};
