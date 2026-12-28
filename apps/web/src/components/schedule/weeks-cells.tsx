import { getInitials } from "@pcobooster/planning-center-models/initials";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { EarlierPerson } from "@pcobooster/planning-center-models/lineup-suggestions";
import {
  openBeyondDeclines,
  openSlotCount,
  usesRoster,
} from "@pcobooster/planning-center-models/open-seats";
import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import { preferenceConflicts } from "@pcobooster/planning-center-models/ranking-reasons";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import {
  TIREDNESS_LABELS,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import type {
  DeclinedPositionPerson,
  FilledPositionPerson,
  PersonWithAvailability,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import { countWeek } from "@pcobooster/planning-center-models/weeks-grid";
import { CircleAlert, Plus, UserPlus } from "@pcobooster/ui/icons";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useId, useState } from "react";

import { AvatarStatus } from "@/components/schedule/avatar-status";
import {
  DeclinedPersonContent,
  ReplaceDeclined,
} from "@/components/schedule/declined-person";
import { usePersonHighlight } from "@/components/schedule/person-highlight";
import { getPlanPersonStatusValue } from "@/components/schedule/plan-person-status";
import { RosterConflictLine } from "@/components/schedule/roster-conflict-line";
import { ScarceCoverLine } from "@/components/schedule/scarce-cover-line";
import {
  PersonAvatar,
  PreferenceConflict,
  SeatChoices,
} from "@/components/schedule/seat-choices";
import { SeatPicker } from "@/components/schedule/seat-picker";
import { WeekCountsLine } from "@/components/schedule/week-counts";
import { DraggablePerson, WeekDrop } from "@/components/schedule/weeks-drag";
import { WeeksPersonMenu } from "@/components/schedule/weeks-person-menu";
import {
  CellSkeleton,
  MissingWeekCell,
} from "@/components/schedule/weeks-skeletons";
import type { FillPosition } from "@/components/schedule/weeks-team";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Item } from "@/components/ui/item";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import type { useFillLineup } from "@/hooks/use-fill-lineup";
import type { useWeeksReview, WeekPlan } from "@/hooks/use-weeks";
import { ReplayMask } from "@/lib/replay-mask";
import { planSlotLink } from "@/lib/schedule-navigation";
import type { PickerSeat } from "@/lib/schedule/seat-people";
import { canReplaceOn, isSoon } from "@/lib/schedule/upcoming";

const FilledPerson = ({
  serviceTypeId,
  week,
  position,
  person,
  conflict,
  canSchedule,
}: {
  serviceTypeId: string;
  week: WeekPlan;
  position: TeamPosition;
  person: FilledPositionPerson;
  conflict: RosterConflict | undefined;
  canSchedule: boolean;
}) => {
  const { isHighlighted, highlightProps } = usePersonHighlight(
    person.personId ?? null
  );
  const nameId = useId();
  const variant = isHighlighted ? "selected" : "default";
  const content = (
    <>
      <AvatarStatus status={getPlanPersonStatusValue(person)} size="sm">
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
    </>
  );
  if (!canSchedule) {
    return (
      <Item size="row" variant={variant} {...highlightProps}>
        {content}
      </Item>
    );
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
          variant={variant}
          {...highlightProps}
          render={<button type="button" aria-labelledby={nameId} />}
        >
          {content}
        </Item>
      }
    />
  );
};

const OpenSlots = ({
  serviceTypeId,
  week,
  position,
  open,
  cover,
  canSchedule,
}: {
  serviceTypeId: string;
  week: WeekPlan;
  position: TeamPosition;
  open: number;
  /** How few people are left to take them. */
  cover: string | null;
  canSchedule: boolean;
}) => {
  const label = `${position.name}, ${open} open${cover === null ? "" : `, ${cover}`}. Choose someone`;
  const soon = isSoon(week.dateKey);
  const content = (
    <>
      <span
        aria-hidden
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full border border-dashed",
          soon
            ? "border-status-declined/50 text-status-declined"
            : "border-muted-foreground/50 text-muted-foreground"
        )}
      >
        {canSchedule ? <UserPlus className="size-3" /> : null}
      </span>
      <span className="flex min-w-0 flex-col">
        <span
          className={cn(
            "text-sm",
            soon ? "text-status-declined" : "text-muted-foreground"
          )}
        >
          {open === 1 ? "Open" : `${open} open`}
        </span>
        <ScarceCoverLine cover={cover} />
      </span>
    </>
  );
  if (!canSchedule) {
    return <Item size="row">{content}</Item>;
  }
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
      canClose
    >
      {content}
    </SeatPicker>
  );
};

/** Someone who said no; pressing the row finds someone else, for whoever schedules the team. */
const DeclinedPerson = ({
  serviceTypeId,
  week,
  position,
  person,
  cover,
  canSchedule,
}: {
  serviceTypeId: string;
  week: WeekPlan;
  position: TeamPosition;
  person: DeclinedPositionPerson;
  cover: string | null;
  canSchedule: boolean;
}) =>
  canSchedule ? (
    <ReplaceDeclined
      person={person}
      size="sm"
      cover={cover}
      seat={{
        serviceTypeId,
        planId: week.plan.id,
        dateKey: week.dateKey,
        position,
      }}
    />
  ) : (
    <Item size="row">
      <DeclinedPersonContent person={person} size="sm" replaceable={false} />
    </Item>
  );

const isUnused = (position: TeamPosition): boolean =>
  openSlotCount(position) === 0 &&
  (position.filledPeople ?? []).length === 0 &&
  (position.declinedPeople ?? []).length === 0;

type WeeksReview = ReturnType<typeof useWeeksReview>;

/** Why to look again: this week goes against what they asked for, or they stand in for someone. */
const SuggestedSeatNote = ({
  person,
  earlierPerson,
}: {
  person: PersonWithAvailability;
  earlierPerson: EarlierPerson | undefined;
}) => {
  const [conflict] = preferenceConflicts(person.recommendationReasoning ?? []);
  if (conflict !== undefined) {
    return (
      <span className="text-xs">
        <PreferenceConflict>{conflict}</PreferenceConflict>
      </span>
    );
  }
  return earlierPerson === undefined ||
    earlierPerson.id === person.id ? null : (
    <span className="text-muted-foreground truncate text-xs">
      instead of <ReplayMask>{earlierPerson.name}</ReplayMask>
    </span>
  );
};

/** Only for someone tired: everyone's score is in the list this seat opens. */
const TiredNote = ({ tiredness }: { tiredness: number | undefined }) =>
  tiredness === undefined || tirednessLevel(tiredness) !== "tired" ? null : (
    <span className="text-muted-foreground text-xs">
      <span className="text-foreground font-semibold tabular-nums">
        {tiredness}
      </span>{" "}
      {TIREDNESS_LABELS.tired}
    </span>
  );

const SuggestedSeat = ({
  seat,
  dateKey,
  person,
  earlierPerson,
  choices,
  failure,
  locked,
  onChoose,
}: {
  seat: OpenRosterSeat;
  dateKey: string;
  person: PersonWithAvailability | null;
  /** Whose turn it was, when an earlier team is coming back. */
  earlierPerson: EarlierPerson | undefined;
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
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">
                  <ReplayMask>{person.fullName}</ReplayMask>
                </span>
                <SuggestedSeatNote
                  person={person}
                  earlierPerson={earlierPerson}
                />
                <TiredNote tiredness={person.tiredness} />
              </span>
              {failure === null ? null : (
                <CircleAlert
                  className="text-destructive size-4 shrink-0"
                  aria-label={failure}
                />
              )}
            </>
          )}
        </span>
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title={seat.positionName}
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
  dateLabel,
}: {
  serviceTypeId: string;
  week: WeekPlan;
  dateLabel: string;
}) => {
  const { plan, groups } = week;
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
        <span className="text-sm font-semibold tabular-nums">{dateLabel}</span>
        <span className="text-muted-foreground truncate text-xs font-normal">
          {isNonEmptyString(title) ? title : "Untitled"}
        </span>
        <span className="text-muted-foreground min-h-4 text-xs font-normal tabular-nums">
          {week.failed ? "Didn’t load" : null}
          {counts === null ? null : (
            <WeekCountsLine counts={counts} soon={isSoon(week.dateKey)} />
          )}
        </span>
      </span>
    </Item>
  );
};

/** A lineup being filled across weeks. */
export interface WeeksFill {
  readonly reviewing: boolean;
  /** A position's seats in the lineup under review; empty when there is none. */
  readonly seatsFor: (
    planId: string,
    position: TeamPosition | null
  ) => readonly OpenRosterSeat[];
  readonly review: WeeksReview;
  readonly added: ReadonlySet<string>;
  readonly failures: ReturnType<typeof useFillLineup>["failures"];
  readonly adding: string | null;
  /** Fills one position in every week; absent where that isn’t possible. */
  readonly onFillPosition?: (position: FillPosition) => void;
}

const ReviewedSeat = ({
  seat,
  dateKey,
  fill: { review, added, failures, adding },
}: {
  seat: OpenRosterSeat;
  dateKey: string;
  fill: WeeksFill;
}) => {
  // Once someone is being added they show with everyone else on the position.
  if (added.has(seat.key) || adding === seat.key) {
    return null;
  }
  if (review.query.data === undefined) {
    return <CellSkeleton />;
  }
  const person = review.picks.get(seat.key)?.person ?? null;
  const failure = failures.get(seat.key);
  return (
    <SuggestedSeat
      seat={seat}
      dateKey={dateKey}
      person={person}
      earlierPerson={review.earlierTeam?.get(seat.key)}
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
};

/** Nobody is needed or on it, so it only shows a way to add someone where that is wanted. */
const UnusedSpot = ({ seat }: { seat: PickerSeat }) => (
  <div className="can-hover:opacity-0 can-hover:hover:opacity-100 can-hover:focus-within:opacity-100 can-hover:has-aria-expanded:opacity-100">
    <SeatPicker
      seat={seat}
      title={seat.position.name}
      label={`Add to ${seat.position.name}`}
    >
      <span
        aria-hidden
        className="text-muted-foreground flex size-6 shrink-0 items-center justify-center"
      >
        <Plus className="size-3.5" />
      </span>
    </SeatPicker>
  </div>
);

export const WeekCell = ({
  serviceTypeId,
  week,
  position,
  unusedPosition,
  canSchedule,
  conflicts,
  awayIds,
  cover,
  fill,
}: {
  serviceTypeId: string;
  week: WeekPlan;
  position: TeamPosition | null;
  /** The position to add someone to where the plan doesn't use it; null among those usually open. */
  unusedPosition: TeamPosition | null;
  /** Whether the viewer can schedule this team; without it the cell is only read. */
  canSchedule: boolean;
  /** Scheduled people who are away that week, by person id. */
  conflicts: ReadonlyMap<string, RosterConflict> | undefined;
  /** Everyone on the team who is away that week; undefined until that is known. */
  awayIds: ReadonlySet<string> | undefined;
  /** How few people are left for its open spots; null while there is a choice. */
  cover: string | null;
  /** Absent where lineups aren't filled, and on spots usually left open. */
  fill: WeeksFill | undefined;
}) => {
  if (week.groups === undefined) {
    return <MissingWeekCell failed={week.failed} />;
  }
  const unused = position ?? unusedPosition;
  if (
    unused !== null &&
    (position === null || isUnused(position)) &&
    canSchedule &&
    fill?.reviewing !== true &&
    canReplaceOn({ dateKey: week.dateKey, position: unused })
  ) {
    return (
      <UnusedSpot
        seat={{
          serviceTypeId,
          planId: week.plan.id,
          dateKey: week.dateKey,
          position: unused,
        }}
      />
    );
  }
  if (position === null) {
    return null;
  }
  const open = openBeyondDeclines(position);
  const seats = fill?.seatsFor(week.plan.id, position) ?? [];
  const spot = { week, position, awayIds };
  const openRow = (
    <OpenSlots
      serviceTypeId={serviceTypeId}
      week={week}
      position={position}
      open={open}
      cover={cover}
      canSchedule={canSchedule}
    />
  );
  const openSlots = canSchedule ? (
    <WeekDrop spot={spot} person={null}>
      {openRow}
    </WeekDrop>
  ) : (
    openRow
  );
  return (
    <div className="flex flex-col gap-0.5">
      {position.filledPeople?.map((person) => {
        const row = (
          <FilledPerson
            key={person.planPersonId}
            serviceTypeId={serviceTypeId}
            week={week}
            position={position}
            person={person}
            conflict={conflicts?.get(person.personId ?? "")}
            canSchedule={canSchedule}
          />
        );
        return canSchedule ? (
          <WeekDrop key={person.planPersonId} spot={spot} person={person}>
            <DraggablePerson spot={spot} person={person}>
              {row}
            </DraggablePerson>
          </WeekDrop>
        ) : (
          row
        );
      })}
      {seats.length === 0
        ? position.declinedPeople?.map((person) => (
            <DeclinedPerson
              key={person.planPersonId}
              serviceTypeId={serviceTypeId}
              week={week}
              position={position}
              person={person}
              cover={cover}
              canSchedule={canSchedule}
            />
          ))
        : null}
      {seats.length > 0 || open === 0 ? null : openSlots}
      {fill === undefined
        ? null
        : seats.map((seat) => (
            <ReviewedSeat
              key={seat.key}
              seat={seat}
              dateKey={week.dateKey}
              fill={fill}
            />
          ))}
    </div>
  );
};
