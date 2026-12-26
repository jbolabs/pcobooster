import { summarizeCandidateSchedule } from "@pcobooster/planning-center-models/candidate-summary";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import {
  otherPlanAssignments,
  positionFromLabel,
} from "@pcobooster/planning-center-models/plan-assignment-labels";
import { preferenceConflicts } from "@pcobooster/planning-center-models/ranking-reasons";
import {
  TIREDNESS_LABELS,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import type { TirednessLevel } from "@pcobooster/planning-center-models/tiredness";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { Plus } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { PlanPersonStatusMenu } from "@/components/schedule/plan-person-status-menu";
import type { PlanPersonStatusValue } from "@/components/schedule/plan-person-status-menu";
import { TirednessPopover } from "@/components/schedule/popovers/tiredness-popover";
import { ScheduleCandidateAvatar } from "@/components/schedule/schedule-candidate-details";
import type { CandidateStatus } from "@/components/schedule/schedule-candidate-details";
import { ScheduleDayBars } from "@/components/schedule/schedule-day-bars";
import { UnsentNotificationMark } from "@/components/schedule/scheduling-notification-mark";
import {
  SongsDoneMark,
  SongsDoneSlot,
} from "@/components/schedule/songs-done-count";
import { TirednessScore } from "@/components/schedule/tiredness-score";
import { Button } from "@/components/ui/button";
import { Item } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSchedulePlanPerson } from "@/hooks/use-schedule-plan-person";
import type { SongsDone } from "@/hooks/use-songs-done";
import { ReplayMask } from "@/lib/replay-mask";
import { cn } from "@/lib/utils";

const STATUS_META: Record<CandidateStatus, { label: string }> = {
  confirmed: { label: "Confirmed" },
  scheduled: { label: "On slot" },
  declined: { label: "Declined" },
  blocked: { label: "Blocked" },
  available: { label: "" },
};

const getStatusVariant = (
  isBlocked: boolean,
  isDeclined: boolean,
  isConfirmed: boolean,
  isScheduled: boolean
): CandidateStatus => {
  if (isBlocked) {
    return "blocked";
  }
  if (isDeclined) {
    return "declined";
  }
  if (isConfirmed) {
    return "confirmed";
  }
  if (isScheduled) {
    return "scheduled";
  }
  return "available";
};

const getDisableReason = (
  missingSelection: boolean,
  isBlocked: boolean,
  isDeclined: boolean,
  isScheduled: boolean
): string | undefined => {
  if (missingSelection) {
    return "Select service type, plan, team, and position to schedule";
  }
  if (isBlocked) {
    return "Person is blocked for this date";
  }
  if (isDeclined) {
    return "Person declined this position";
  }
  if (isScheduled) {
    return "Already scheduled for this selected plan and position";
  }
  return undefined;
};

const getCurrentStatus = (
  isConfirmed: boolean,
  isDeclined: boolean
): PlanPersonStatusValue => {
  if (isConfirmed) {
    return "confirmed";
  }
  if (isDeclined) {
    return "declined";
  }
  return "scheduled";
};

const getSlotStatus = (
  isScheduled: boolean,
  isConfirmed: boolean,
  isDeclined: boolean
): PlanPersonStatusValue | null => {
  if (!isScheduled) {
    return null;
  }
  return getCurrentStatus(isConfirmed, isDeclined);
};

const ScheduleCandidateAction = ({
  person,
  serviceTypeId,
  planId,
  teamId,
  positionId,
  isBlocked,
  unavailableLabel,
  isScheduled,
  isConfirmed,
  isDeclined,
  isScheduling,
  canSchedule,
  disableReason,
  notNotified,
  onSchedule,
  onScheduleSuccess,
  onScheduleError,
}: {
  person: PersonWithAvailability;
  serviceTypeId?: string | null;
  planId?: string | null;
  teamId?: string | null;
  positionId?: string | null;
  isBlocked: boolean;
  /** Blocked or Declined, shown instead of Add. */
  unavailableLabel: string | null;
  isScheduled: boolean;
  isConfirmed: boolean;
  isDeclined: boolean;
  isScheduling: boolean;
  canSchedule: boolean;
  disableReason?: string;
  notNotified: boolean;
  onSchedule: () => void;
  onScheduleSuccess?: () => void;
  onScheduleError?: (message: string) => void;
}) => {
  // Someone who declined while on the slot has "Declined" in their status menu.
  const showsLabel = unavailableLabel !== null && (isBlocked || !isScheduled);
  const label = showsLabel ? (
    <span
      className={cn(
        "shrink-0 px-3 text-sm font-medium",
        isBlocked ? "text-status-scheduled" : "text-status-declined"
      )}
    >
      {unavailableLabel}
    </span>
  ) : null;
  if (showsLabel && !isScheduled) {
    return label;
  }
  return (
    <div className="flex shrink-0 items-center justify-end gap-2 @2xl/people:w-31">
      {label}
      {isScheduled && notNotified ? <UnsentNotificationMark /> : null}
      {isScheduled ? (
        <PlanPersonStatusMenu
          planPersonId={person.scheduledPlanPersonId}
          serviceTypeId={serviceTypeId}
          personId={person.id}
          personName={person.fullName}
          planId={planId}
          teamId={teamId}
          positionId={positionId}
          currentStatus={getCurrentStatus(isConfirmed, isDeclined)}
          onSuccess={onScheduleSuccess}
          onError={onScheduleError}
        />
      ) : (
        <Button
          variant="secondary"
          size="sm"
          className="shrink-0 max-sm:h-10"
          aria-label={
            isScheduling
              ? "Adding person to position"
              : "Add person to position"
          }
          disabled={!canSchedule || isScheduling}
          onClick={onSchedule}
          title={disableReason}
        >
          {isScheduling ? (
            <>
              <Spinner className="size-3.5" />
              Adding
            </>
          ) : (
            <>
              <Plus aria-hidden />
              Add
            </>
          )}
        </Button>
      )}
    </div>
  );
};

export interface ScheduleCandidateTileProps {
  person: PersonWithAvailability;
  /** Their assignment here has a prepared, unsent scheduling email. */
  notNotified: boolean;
  serviceTypeId?: string | null;
  planId?: string | null;
  planReferenceDate?: Date | null;
  teamId?: string | null;
  positionId?: string | null;
  teamName?: string | null;
  positionName?: string | null;
  oneOff?: boolean;
  /** History or availability is still loading. */
  scorePending?: boolean;
  /** History didn't load. */
  historyUnknown?: boolean;
  /** What each has done of the plan's songs, where that matters. */
  songsDone: SongsDone | null;
  /** Show the day bars of their schedule around the plan. */
  showHistory?: boolean;
  onScheduleSuccess?: () => void;
  onScheduleError?: (message: string) => void;
}

/** When they last serve, the songs they have done, then the rest where it fits whole. */
const ServedAndSongs = ({
  served: [first, ...rest],
  personId,
  songsDone,
}: {
  served: readonly string[];
  personId: string;
  songsDone: SongsDone;
}) => (
  <div className="flex">
    {first === undefined ? null : (
      <span className="min-w-0 truncate">{first}</span>
    )}
    <SongsDoneSlot personId={personId} songsDone={songsDone}>
      {(songs) => (
        <>
          {first === undefined ? null : (
            <span className="whitespace-pre"> · </span>
          )}
          <SongsDoneMark songs={songs} />
        </>
      )}
    </SongsDoneSlot>
    {rest.length === 0 ? null : (
      // The strut lets text that is too wide wrap out of sight instead of being cut.
      <span className="flex h-lh min-w-0 flex-1 flex-wrap overflow-hidden">
        <span className="h-lh w-px" aria-hidden />
        <span className="whitespace-pre"> · {rest.join(" · ")}</span>
      </span>
    )}
  </div>
);

/**
 * Under a name: other positions on this plan and Planning Center preferences this plan goes
 * against on one line, then when they last and next serve.
 */
const CandidateFacts = ({
  person,
  planReferenceDate,
  alsoOn,
  onThisPlan,
  pending,
  songsDone,
}: {
  person: PersonWithAvailability;
  planReferenceDate: Date | null;
  alsoOn: string[];
  onThisPlan: boolean;
  pending: boolean;
  songsDone: SongsDone | null;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  if (pending && person.frequency === undefined) {
    return <Skeleton variant="text" className="h-3 w-40" />;
  }
  const notes = [
    ...alsoOn.map((position) => ({
      text: `Also on ${position}`,
      className: "text-status-info",
    })),
    ...preferenceConflicts(person.recommendationReasoning ?? []).map(
      (conflict) => ({ text: conflict, className: "text-status-scheduled" })
    ),
  ];
  const served = summarizeCandidateSchedule(
    person.frequency,
    planReferenceDate,
    orgTimeZone,
    { onThisPlan }
  );
  return (
    // Sized by the row, not its text, so a long line truncates instead of widening the list.
    <div className="text-muted-foreground text-xs leading-snug contain-inline-size">
      {notes.length === 0 ? null : (
        <p className="truncate">
          {notes.map((note, index) => (
            <span key={note.text} className={note.className}>
              {index > 0 ? " · " : null}
              {note.text}
            </span>
          ))}
        </p>
      )}
      {songsDone === null ? (
        <p className="truncate">{served.join(" · ")}</p>
      ) : (
        <ServedAndSongs
          served={served}
          personId={person.id}
          songsDone={songsDone}
        />
      )}
    </div>
  );
};

const tirednessFill: Record<TirednessLevel, string> = {
  rested: "bg-status-confirmed-bright",
  busy: "bg-status-scheduled-bright",
  tired: "bg-status-declined-bright",
};

/** How tired they are, 0 to 100, with a bar that fills as they serve more. */
const CandidateTiredness = ({
  tiredness,
  reasoning,
  pending,
  className,
}: {
  tiredness: number | undefined;
  reasoning: string[] | undefined;
  pending: boolean;
  className?: string;
}) => {
  if (tiredness === undefined) {
    return pending ? <Skeleton variant="text" className="h-5 w-12" /> : null;
  }
  const level = tirednessLevel(tiredness);
  const fill: CSSProperties & { "--tiredness-width": string } = {
    "--tiredness-width": `${tiredness}%`,
  };
  return (
    <TirednessPopover tiredness={tiredness} reasoning={reasoning}>
      <Item
        size="pill"
        className={cn("w-17 shrink-0 flex-col items-end sm:w-20", className)}
        render={
          <button
            type="button"
            aria-label={`Tiredness ${tiredness}, ${TIREDNESS_LABELS[level]}. See why`}
          />
        }
      >
        <TirednessScore tiredness={tiredness} />
        <span className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
          <span
            className={cn(
              "block h-full w-(--tiredness-width) rounded-full",
              tirednessFill[level]
            )}
            style={fill}
          />
        </span>
      </Item>
    </TirednessPopover>
  );
};

/**
 * The row's day bars, inset to line up under the name. They stay mounted while hidden
 * so the Show history switch can open and close the space behind them.
 */
const CandidateHistory = ({
  show,
  person,
  planReferenceDate,
  pending,
  unknown,
}: {
  show: boolean;
  person: PersonWithAvailability;
  planReferenceDate: Date | null;
  pending: boolean;
  unknown: boolean;
}) => (
  <div
    className="history-collapse basis-full @2xl/people:order-2 @2xl/people:w-2/5 @2xl/people:shrink-0 @2xl/people:basis-auto @2xl/people:self-stretch @2xl/people:data-[open=false]:hidden"
    data-open={show}
    inert={!show}
  >
    <div>
      <div className="h-full pt-1.5 @2xl/people:pt-0">
        <ScheduleDayBars
          history={person.serviceHistory ?? []}
          planReferenceDate={planReferenceDate}
          pending={pending}
          unknown={unknown}
          reveal={show}
        />
      </div>
    </div>
  </div>
);

const ScheduleErrorLine = ({ error }: { error: string | null }) =>
  error === null || error === "" ? null : (
    <p className="text-destructive basis-full pb-2 text-xs">{error}</p>
  );

const ScheduleCandidateIdentity = ({
  fullName,
  isUnavailableForSlot,
  summary,
}: {
  fullName: string;
  isUnavailableForSlot: boolean;
  summary: ReactNode;
}) => (
  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
    <div className="flex min-w-0 items-center gap-1">
      <p
        className={cn(
          "text-foreground min-w-0 truncate text-sm leading-tight font-medium",
          isUnavailableForSlot && "text-muted-foreground line-through"
        )}
      >
        <ReplayMask>{fullName}</ReplayMask>
      </p>
    </div>
    {summary}
  </div>
);

export const ScheduleCandidateTile = ({
  person,
  notNotified,
  serviceTypeId,
  planId,
  planReferenceDate = null,
  teamId,
  positionId,
  teamName,
  positionName,
  oneOff = false,
  scorePending = false,
  historyUnknown = false,
  songsDone,
  showHistory = true,
  onScheduleSuccess,
  onScheduleError,
}: ScheduleCandidateTileProps) => {
  const isConfirmed = person.isConfirmedForSelectedPlanPosition === true;
  const isDeclined = person.isDeclinedForSelectedPlanPosition === true;
  const isBlocked = person.isBlockedForDate === true;
  const fromServerScheduled =
    person.isScheduledForSelectedPlanPosition === true || isConfirmed;

  const missingSelection = [serviceTypeId, planId, teamId, positionId].some(
    (id) => !isNonEmptyString(id)
  );
  const canScheduleForHook =
    !missingSelection && !isBlocked && !isDeclined && !fromServerScheduled;

  const { isScheduling, scheduleSuccess, scheduleError, handleSchedule } =
    useSchedulePlanPerson({
      serviceTypeId,
      planId,
      teamId,
      positionId,
      teamName,
      positionName,
      canSchedule: canScheduleForHook,
      onScheduleSuccess,
      onScheduleError,
      oneOff,
    });

  const isScheduled = fromServerScheduled || scheduleSuccess;

  const selectedPlanAssignments = otherPlanAssignments(
    person.selectedPlanAssignmentLabels ?? [],
    teamName,
    positionName
  );
  const isScheduledElsewhereOnPlan =
    !isDeclined && selectedPlanAssignments.length > 0;

  const statusVariant = getStatusVariant(
    isBlocked,
    isDeclined,
    isConfirmed,
    isScheduled
  );
  const statusMeta = STATUS_META[statusVariant];

  const isUnavailableForSlot = isBlocked || isDeclined;
  const unavailableSlotLabel = isUnavailableForSlot ? statusMeta.label : null;

  const disableReason = getDisableReason(
    missingSelection,
    isBlocked,
    isDeclined,
    isScheduled
  );

  const canSchedule = disableReason === undefined;

  const slotStatus = getSlotStatus(isScheduled, isConfirmed, isDeclined);
  const alsoOn = isScheduledElsewhereOnPlan
    ? selectedPlanAssignments.map(positionFromLabel)
    : [];

  return (
    <article className="group/row hover:bg-muted/30 relative flex flex-wrap items-center px-4 py-2.5 @2xl/people:min-h-15 @2xl/people:flex-nowrap @2xl/people:gap-4 @2xl/people:py-0">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 max-[19rem]:basis-full @2xl/people:order-1 @2xl/people:gap-3 @2xl/people:py-2">
        <ScheduleCandidateAvatar
          person={person}
          statusLabel={statusMeta.label}
          slotStatus={slotStatus}
          isBlocked={isBlocked}
          isDeclined={isDeclined}
          isScheduledElsewhereOnPlan={isScheduledElsewhereOnPlan}
          selectedPlanAssignments={selectedPlanAssignments}
        />

        <ScheduleCandidateIdentity
          fullName={person.fullName}
          isUnavailableForSlot={isUnavailableForSlot}
          summary={
            <CandidateFacts
              person={person}
              planReferenceDate={planReferenceDate}
              alsoOn={alsoOn}
              onThisPlan={isScheduled || isScheduledElsewhereOnPlan}
              pending={scorePending}
              songsDone={isUnavailableForSlot ? null : songsDone}
            />
          }
        />
      </div>
      <div className="flex shrink-0 items-center gap-1 pl-2 max-[19rem]:w-full max-[19rem]:justify-between max-[19rem]:pt-1 max-[19rem]:pl-0 @2xl/people:order-3 @2xl/people:w-54 @2xl/people:justify-end @2xl/people:pl-0">
        {isBlocked ? null : (
          <CandidateTiredness
            tiredness={person.tiredness}
            reasoning={person.recommendationReasoning}
            pending={scorePending}
            // The status menu needs the room on phones.
            className={isScheduled ? "max-sm:hidden" : undefined}
          />
        )}
        <ScheduleCandidateAction
          isBlocked={isBlocked}
          unavailableLabel={unavailableSlotLabel}
          person={person}
          serviceTypeId={serviceTypeId}
          planId={planId}
          teamId={teamId}
          positionId={positionId}
          isScheduled={isScheduled}
          isConfirmed={isConfirmed}
          isDeclined={isDeclined}
          isScheduling={isScheduling}
          canSchedule={canSchedule}
          disableReason={disableReason}
          notNotified={notNotified}
          onSchedule={() => {
            handleSchedule(person);
          }}
          onScheduleSuccess={onScheduleSuccess}
          onScheduleError={onScheduleError}
        />
      </div>

      <CandidateHistory
        show={showHistory}
        person={person}
        planReferenceDate={planReferenceDate}
        pending={scorePending}
        unknown={historyUnknown}
      />

      <ScheduleErrorLine error={scheduleError} />
    </article>
  );
};
