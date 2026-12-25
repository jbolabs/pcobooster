import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import {
  openBeyondDeclines,
  usesRoster,
} from "@pcobooster/planning-center-models/open-seats";
import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import type {
  FilledPositionPerson,
  PersonWithAvailability,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import { Link } from "@tanstack/react-router";
import { CalendarSearch, CircleAlert, UserPlus } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { AvatarStatus } from "@/components/schedule/avatar-status";
import { ReplaceDeclined } from "@/components/schedule/declined-person";
import { usePersonHighlight } from "@/components/schedule/person-highlight";
import { getPlanPersonStatusValue } from "@/components/schedule/plan-person-status";
import { PlanPersonStatusMenu } from "@/components/schedule/plan-person-status-menu";
import { RosterConflictLine } from "@/components/schedule/roster-conflict-line";
import { PersonAvatar, SeatChoices } from "@/components/schedule/seat-choices";
import { SeatPicker } from "@/components/schedule/seat-picker";
import { TirednessScore } from "@/components/schedule/tiredness-score";
import { CellSkeleton } from "@/components/schedule/weeks-skeletons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Item } from "@/components/ui/item";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import type { useFillLineup } from "@/hooks/use-fill-lineup";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { useWeeksReview, WeekPlan } from "@/hooks/use-weeks";
import { ReplayMask } from "@/lib/replay-mask";
import { planSlotLink } from "@/lib/schedule-navigation";
import { countWeek } from "@/lib/schedule/weeks-grid";

const FilledPerson = ({
  serviceTypeId,
  planId,
  position,
  person,
  conflict,
}: {
  serviceTypeId: string;
  planId: string;
  position: TeamPosition;
  person: FilledPositionPerson;
  conflict: RosterConflict | undefined;
}) => {
  const { isHighlighted, highlightProps } = usePersonHighlight(
    person.personId ?? null
  );
  const status = getPlanPersonStatusValue(person);
  const nameId = useId();
  return (
    <PlanPersonStatusMenu
      planPersonId={person.planPersonId}
      currentStatus={status}
      serviceTypeId={serviceTypeId}
      personId={person.personId}
      personName={person.name}
      planId={planId}
      teamId={position.teamId}
      positionId={position.id}
      onError={(message) => {
        toast.error(message);
      }}
      trigger={
        <Item
          size="row"
          variant={isHighlighted ? "selected" : "default"}
          {...highlightProps}
          render={<button type="button" aria-labelledby={nameId} />}
        >
          <AvatarStatus status={status} size="sm">
            <Avatar size="sm">
              <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
              <AvatarFallback>{getInitials(person.name)}</AvatarFallback>
            </Avatar>
          </AvatarStatus>
          <span id={nameId} className="flex min-w-0 flex-col">
            <span className="truncate text-sm">
              <ReplayMask>{person.name}</ReplayMask>
            </span>
            <RosterConflictLine conflict={conflict} />
          </span>
        </Item>
      }
    >
      <DropdownMenuItem
        render={
          <Link
            {...planSlotLink({
              serviceTypeId,
              planId,
              view: "assign",
              teamId: position.teamId,
              positionId: position.id,
            })}
          />
        }
      >
        <CalendarSearch className="size-3.5" aria-hidden />
        Open in Assign
      </DropdownMenuItem>
    </PlanPersonStatusMenu>
  );
};

const OpenSlots = ({
  serviceTypeId,
  week,
  position,
  open,
}: {
  serviceTypeId: string;
  week: WeekPlan;
  position: TeamPosition;
  open: number;
}) => {
  const label = `${position.name}, ${open} open. Choose someone`;
  const content = (
    <>
      <span
        aria-hidden
        className="border-status-declined/50 text-status-declined flex size-6 shrink-0 items-center justify-center rounded-full border border-dashed"
      >
        <UserPlus className="size-3" />
      </span>
      <span className="text-status-declined text-sm">
        {open === 1 ? "Open" : `${open} open`}
      </span>
    </>
  );
  // A position made for one plan has no roster to choose from, so Assign searches everyone.
  if (!usesRoster(position)) {
    return (
      <Item
        size="row"
        render={
          <Link
            {...planSlotLink({
              serviceTypeId,
              planId: week.plan.id,
              view: "assign",
              teamId: position.teamId,
              positionId: position.id,
            })}
            aria-label={label}
          />
        }
      >
        {content}
      </Item>
    );
  }
  return (
    <SeatPicker
      seat={{
        serviceTypeId,
        planId: week.plan.id,
        dateKey: week.dateKey,
        position,
      }}
      title={position.name}
      label={label}
    >
      {content}
    </SeatPicker>
  );
};

type WeeksReview = ReturnType<typeof useWeeksReview>;

const SuggestedSeat = ({
  seat,
  dateKey,
  person,
  choices,
  failure,
  locked,
  onChoose,
}: {
  seat: OpenRosterSeat;
  dateKey: string;
  person: PersonWithAvailability | null;
  choices: readonly PersonWithAvailability[];
  failure: string | null;
  locked: boolean;
  onChoose: (personId: string | null) => void;
}) => {
  const [open, setOpen] = useState(false);
  const labelId = useId();
  const { isHighlighted, highlightProps } = usePersonHighlight(
    person?.id ?? null
  );
  if (choices.length === 0) {
    return (
      <span className="text-muted-foreground flex min-h-10 items-center px-1.5 text-sm">
        No one free
      </span>
    );
  }
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger
        disabled={locked}
        render={
          <Item
            size="row"
            variant={isHighlighted ? "selected" : "muted"}
            {...highlightProps}
            render={<button type="button" aria-labelledby={labelId} />}
          />
        }
      >
        <span id={labelId} className="contents">
          <span className="sr-only">{`${seat.positionName}: `}</span>
          {person === null ? (
            <span className="text-muted-foreground text-sm">Left open</span>
          ) : (
            <>
              <PersonAvatar person={person} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                <ReplayMask>{person.fullName}</ReplayMask>
              </span>
              {failure === null ? null : (
                <CircleAlert
                  className="text-destructive size-4 shrink-0"
                  aria-label={failure}
                />
              )}
              {failure !== null || person.tiredness === undefined ? null : (
                <TirednessScore tiredness={person.tiredness} variant="number" />
              )}
            </>
          )}
        </span>
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title={seat.positionName}
        showTitle
        align="start"
        className="w-80"
      >
        {failure === null ? null : (
          <p className="text-destructive px-3 py-2 text-sm">{failure}</p>
        )}
        <SeatChoices
          chosenId={person?.id ?? null}
          choices={choices}
          dateKey={dateKey}
          onChoose={(personId) => {
            onChoose(personId);
            setOpen(false);
          }}
          onLeaveOpen={() => {
            onChoose(null);
            setOpen(false);
          }}
        />
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};

export const WeekHeading = ({
  serviceTypeId,
  week,
}: {
  serviceTypeId: string;
  week: WeekPlan;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const { plan, dateKey, groups } = week;
  const title = plan.seriesTitle ?? plan.title;
  const counts = groups === undefined ? null : countWeek(groups);
  return (
    <Item
      size="row"
      render={
        <Link
          {...planSlotLink({
            serviceTypeId,
            planId: plan.id,
            view: "lineup",
            teamId: null,
            positionId: null,
          })}
        />
      }
    >
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold tabular-nums">
          {formatCalendarDateLabel(
            new Date(dateKey),
            orgTimeZone,
            "weekdayMonthDay"
          )}
        </span>
        <span className="text-muted-foreground truncate text-xs font-normal">
          {isNonEmptyString(title) ? title : "Untitled"}
        </span>
        <span className="text-muted-foreground min-h-4 text-xs font-normal tabular-nums">
          {counts !== null && counts.open > 0 ? (
            <span className="text-status-declined">{counts.open} open</span>
          ) : null}
          {counts !== null && counts.open > 0 && counts.pending > 0
            ? " · "
            : null}
          {counts !== null && counts.pending > 0
            ? `${counts.pending} pending`
            : null}
        </span>
      </span>
    </Item>
  );
};

export const WeekCell = ({
  serviceTypeId,
  week,
  position,
  conflicts,
  seats,
  review,
  added,
  failures,
  adding,
}: {
  serviceTypeId: string;
  week: WeekPlan;
  position: TeamPosition | null;
  /** Scheduled people who are away that week, by person id. */
  conflicts: ReadonlyMap<string, RosterConflict> | undefined;
  /** This position's seats in the lineup under review; empty when there is none. */
  seats: readonly OpenRosterSeat[];
  review: WeeksReview;
  added: ReadonlySet<string>;
  failures: ReturnType<typeof useFillLineup>["failures"];
  adding: string | null;
}) => {
  if (week.groups === undefined) {
    return <CellSkeleton />;
  }
  if (position === null) {
    return null;
  }
  const open = openBeyondDeclines(position);
  return (
    <div className="flex flex-col gap-0.5">
      {position.filledPeople?.map((person) => (
        <FilledPerson
          key={person.planPersonId}
          serviceTypeId={serviceTypeId}
          planId={week.plan.id}
          position={position}
          person={person}
          conflict={conflicts?.get(person.personId ?? "")}
        />
      ))}
      {seats.length === 0
        ? position.declinedPeople?.map((person) => (
            <ReplaceDeclined
              key={person.planPersonId}
              person={person}
              size="sm"
              seat={{
                serviceTypeId,
                planId: week.plan.id,
                dateKey: week.dateKey,
                position,
              }}
            />
          ))
        : null}
      {seats.length === 0 && open > 0 ? (
        <OpenSlots
          serviceTypeId={serviceTypeId}
          week={week}
          position={position}
          open={open}
        />
      ) : null}
      {seats.map((seat) => {
        // Once someone is being added they show with everyone else on the position.
        if (added.has(seat.key) || adding === seat.key) {
          return null;
        }
        if (review.query.data === undefined) {
          return <CellSkeleton key={seat.key} />;
        }
        const person = review.picks.get(seat.key)?.person ?? null;
        const failure = failures.get(seat.key);
        return (
          <SuggestedSeat
            key={seat.key}
            seat={seat}
            dateKey={week.dateKey}
            person={person}
            choices={review.choices.get(seat.key) ?? []}
            failure={
              failure !== undefined && failure.personId === person?.id
                ? failure.message
                : null
            }
            locked={adding !== null}
            onChoose={(personId) => {
              review.choose(seat, personId);
            }}
          />
        );
      })}
    </div>
  );
};
