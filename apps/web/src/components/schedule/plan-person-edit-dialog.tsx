import { formatWallTimeInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import { positionsToMoveTo } from "@pcobooster/planning-center-models/move-position";
import type { MoveTarget } from "@pcobooster/planning-center-models/move-position";
import { describeRosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import type {
  FilledPositionPerson,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { ArrowLeftRight, CircleAlert, Trash } from "@pcobooster/ui/icons";
import { useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";

import {
  getPlanPersonStatusValue,
  STATUS_ITEMS,
  STATUS_TO_CODE,
} from "@/components/schedule/plan-person-status";
import type { PlanPersonStatusValue } from "@/components/schedule/plan-person-status";
import { formatPlanTimeRangeLabel } from "@/components/schedule/plan-time-display";
import { ReplacePersonDialog } from "@/components/schedule/replace-person-dialog";
import { SchedulingNotificationNote } from "@/components/schedule/scheduling-notification-mark";
import { ScheduleStatusDot } from "@/components/schedule/status-dot";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { MiddleTruncate } from "@/components/ui/middle-truncate";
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
import {
  SelectionPickerCheckbox,
  SelectionPickerOption,
  SelectionPickerShell,
} from "@/components/ui/selection-picker";
import { selectionPickerSectionTitleClass } from "@/components/ui/selection-picker-styles";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useServiceTypePositions } from "@/hooks/use-service-type-positions";
import { ReplayMask } from "@/lib/replay-mask";
import { moveOnPlan } from "@/lib/schedule/move-on-plan";
import { saveAssignment } from "@/lib/schedule/save-assignment";
import type { PickerSeat } from "@/lib/schedule/seat-people";
import { unscheduleWithUndo } from "@/lib/schedule/unschedule-with-undo";
import { canReplaceOn } from "@/lib/schedule/upcoming";
import { cn } from "@/lib/utils";

interface PlanPersonEditDialogProps {
  person: FilledPositionPerson;
  /** Why the person may not make it, when something says so. */
  conflict?: RosterConflict;
  teamName: string;
  positionName: string;
  planTimes: PlanTime[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  serviceTypeId: string | null;
  planId: string | null;
  teamId: string;
  positionId: string;
  /** Their team as the plan has it, for moving them to another of its positions. */
  group?: TeamPositionGroup;
  /** Their spot, to choose someone else for; null where nobody can be chosen in place. */
  seat: PickerSeat | null;
}

const formatPlanTimeScheduleLabel = (
  planTime: PlanTime,
  timeZone: string
): string => {
  const starts = formatWallTimeInTimeZone(planTime.startsAt, timeZone);
  const ends = planTime.endsAt
    ? formatWallTimeInTimeZone(planTime.endsAt, timeZone)
    : null;

  return formatPlanTimeRangeLabel({
    startDate: starts.dateKey,
    startTime: starts.timeValue,
    endDate: ends?.dateKey ?? starts.dateKey,
    endTime: ends?.timeValue ?? "",
  });
};

const haveSameIds = (a: string[], b: string[]): boolean => {
  if (a.length !== b.length) {
    return false;
  }
  const aSet = new Set(a);
  return b.every((id) => aSet.has(id));
};

const toggleId = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id];

const PlanPersonStatusPicker = ({
  value,
  onChange,
}: {
  value: PlanPersonStatusValue;
  onChange: (value: PlanPersonStatusValue) => void;
}) => (
  <section className="flex flex-col gap-2.5">
    <h3 className={cn(selectionPickerSectionTitleClass, "label-inset-field")}>
      Status
    </h3>
    <SelectionPickerShell layout="segment">
      {STATUS_ITEMS.map(({ value: itemValue, label, status }) => {
        const selected = value === itemValue;

        return (
          <SelectionPickerOption
            key={itemValue}
            selected={selected}
            layout="segment"
            onClick={() => {
              onChange(itemValue);
            }}
          >
            <ScheduleStatusDot status={status} aria-hidden />
            <span className="truncate">{label}</span>
          </SelectionPickerOption>
        );
      })}
    </SelectionPickerShell>
  </section>
);

const PlanPersonTimesPicker = ({
  planTimes,
  selectedTimeIds,
  canEdit,
  timeZone,
  onToggle,
}: {
  planTimes: PlanTime[];
  selectedTimeIds: string[];
  canEdit: boolean;
  timeZone: string;
  onToggle: (planTimeId: string) => void;
}) => {
  const selectedTimeIdSet = new Set(selectedTimeIds);

  return (
    <section className="flex flex-col gap-2.5">
      <h3 className={cn(selectionPickerSectionTitleClass, "label-inset-field")}>
        Times
      </h3>
      <SelectionPickerShell>
        {planTimes.map((planTime) => {
          const selected = selectedTimeIdSet.has(planTime.id);

          return (
            <SelectionPickerOption
              key={planTime.id}
              selected={selected}
              disabled={!canEdit}
              onClick={() => {
                onToggle(planTime.id);
              }}
            >
              <SelectionPickerCheckbox selected={selected} />
              <span className="min-w-0 flex-1">
                <span className="block min-w-0 text-sm font-medium">
                  <MiddleTruncate text={planTime.name} />
                </span>
                <span className="text-muted-foreground block truncate text-xs">
                  {formatPlanTimeScheduleLabel(planTime, timeZone)}
                </span>
              </span>
            </SelectionPickerOption>
          );
        })}
      </SelectionPickerShell>
      {canEdit ? null : (
        <p className="text-muted-foreground text-xs">
          Plan times cannot be edited for this assignment.
        </p>
      )}
    </section>
  );
};

const RosterConflictNote = ({
  conflict,
  timeZone,
}: {
  conflict: RosterConflict;
  timeZone: string;
}) => (
  <div className="text-status-scheduled flex items-start gap-2 text-xs">
    <span aria-hidden className="flex h-lh shrink-0 items-center">
      <CircleAlert className="size-3.5" />
    </span>
    <div>
      {describeRosterConflict(conflict, timeZone).map((reason) => (
        <p key={reason}>{reason}</p>
      ))}
    </div>
  </div>
);

/** Where on their team someone could be: every position but those they are on already. */
const PlanPersonPositionPicker = ({
  personId,
  team,
  positionId,
  positionName,
  value,
  onChange,
}: {
  personId: string;
  team: PlanPersonTeam;
  positionId: string;
  positionName: string;
  /** The position picked, or null for the one they are on. */
  value: MoveTarget | null;
  onChange: (value: MoveTarget | null) => void;
}) => {
  const { data: allTeams = [] } = useServiceTypePositions(
    team.serviceTypeId,
    true
  );
  const choices = positionsToMoveTo(
    team.group,
    allTeams.find(({ teamId }) => teamId === team.group.teamId),
    { personId, positionId }
  );
  const id = useId();
  if (choices.length === 0) {
    return null;
  }
  return (
    <section className="flex flex-col gap-2.5">
      <label
        htmlFor={id}
        className={cn(selectionPickerSectionTitleClass, "label-inset-field")}
      >
        Position
      </label>
      <NativeSelect
        id={id}
        className="w-full"
        value={value?.id ?? positionId}
        onChange={(event) => {
          onChange(
            choices.find((choice) => choice.id === event.target.value) ?? null
          );
        }}
      >
        <NativeSelectOption value={positionId}>
          {positionName}
        </NativeSelectOption>
        {choices.map(({ id: choiceId, name, openCount }) => (
          <NativeSelectOption key={choiceId} value={choiceId}>
            {openCount > 0 ? `${name} (${openCount} open)` : name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </section>
  );
};

/** The team someone is on, for moving them to another of its positions. */
interface PlanPersonTeam {
  serviceTypeId: string;
  group: TeamPositionGroup;
}

interface AssignmentDraft {
  status: PlanPersonStatusValue;
  timeIds: string[];
  /** Another position to move them to. */
  moveTo: MoveTarget | null;
}

const PlanPersonEditDialogBody = ({
  person,
  conflict,
  teamName,
  positionName,
  planTimes,
  draft,
  team,
  positionId,
  canEditTimes,
  onChange,
  onReplace,
  onUnschedule,
}: Pick<
  PlanPersonEditDialogProps,
  | "person"
  | "conflict"
  | "teamName"
  | "positionName"
  | "planTimes"
  | "positionId"
> & {
  team: PlanPersonTeam | null;
  draft: AssignmentDraft;
  canEditTimes: boolean;
  onChange: (draft: AssignmentDraft) => void;
  /** Absent where nobody can be chosen in place. */
  onReplace?: () => void;
  onUnschedule: () => void;
}) => {
  const timeZone = useOrganizationTimeZone();
  return (
    <ResponsiveDialogContent className="sm:max-w-md">
      <ResponsiveDialogHeader>
        <div className="flex items-center gap-2.5 md:pr-8">
          <Avatar className="max-md:size-10" size="sm">
            <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
            <AvatarFallback>{getInitials(person.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <ResponsiveDialogTitle>
              <ReplayMask>{person.name}</ReplayMask>
            </ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              {teamName} · {positionName}
            </ResponsiveDialogDescription>
          </div>
        </div>
      </ResponsiveDialogHeader>
      <div className="flex min-h-0 flex-col gap-4 max-md:overflow-y-auto max-md:overscroll-contain max-md:px-4">
        <div className="flex flex-col gap-2">
          <PlanPersonStatusPicker
            value={draft.status}
            onChange={(status) => {
              onChange({ ...draft, status });
            }}
          />
          <SchedulingNotificationNote notification={person.notification} />
          {conflict === undefined ? null : (
            <RosterConflictNote conflict={conflict} timeZone={timeZone} />
          )}
        </div>
        {team === null ? null : (
          <PlanPersonPositionPicker
            personId={person.personId ?? person.id}
            team={team}
            positionId={positionId}
            positionName={positionName}
            value={draft.moveTo}
            onChange={(moveTo) => {
              onChange({ ...draft, moveTo });
            }}
          />
        )}
        {planTimes.length > 0 ? (
          <PlanPersonTimesPicker
            planTimes={planTimes}
            selectedTimeIds={draft.timeIds}
            canEdit={canEditTimes}
            timeZone={timeZone}
            onToggle={(planTimeId) => {
              onChange({
                ...draft,
                timeIds: toggleId(draft.timeIds, planTimeId),
              });
            }}
          />
        ) : null}
      </div>
      <ResponsiveDialogFooter>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          className="sm:mr-auto"
          onClick={onUnschedule}
        >
          <Trash className="size-4" aria-hidden />
          Unschedule
        </Button>
        {onReplace === undefined ? null : (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onReplace}
          >
            <ArrowLeftRight className="size-4" aria-hidden />
            Replace
          </Button>
        )}
      </ResponsiveDialogFooter>
    </ResponsiveDialogContent>
  );
};

/** Someone's status and times on a plan. Closing it saves what changed. */
export const PlanPersonEditDialog = ({
  open,
  onOpenChange,
  person,
  planTimes,
  serviceTypeId,
  planId,
  teamId,
  positionId,
  group,
  seat,
  ...details
}: PlanPersonEditDialogProps) => {
  const queryClient = useQueryClient();
  const saved: AssignmentDraft = {
    status: getPlanPersonStatusValue(person),
    timeIds: person.assignedTimeIds ?? [],
    moveTo: null,
  };
  /** Null until something is changed. */
  const [draft, setDraft] = useState<AssignmentDraft | null>(null);
  const [replacing, setReplacing] = useState(false);
  const replaceable = seat !== null && canReplaceOn(seat);
  const { personId, planPersonId } = person;
  const context = {
    serviceTypeId,
    personId: person.id,
    planId,
    teamId,
    positionId,
  };
  const timesOwner =
    isNonEmptyString(serviceTypeId) &&
    isNonEmptyString(planId) &&
    isNonEmptyString(personId)
      ? { serviceTypeId, planId, personId, planPersonId }
      : null;

  const closeAndSave = () => {
    onOpenChange(false);
    setDraft(null);
    if (draft === null) {
      return;
    }
    saveAssignment(queryClient, {
      status:
        draft.status === saved.status
          ? null
          : { planPersonId, status: STATUS_TO_CODE[draft.status], context },
      times:
        timesOwner === null || haveSameIds(draft.timeIds, saved.timeIds)
          ? null
          : {
              ...timesOwner,
              timeIds: draft.timeIds,
              previousTimeIds: saved.timeIds,
            },
    });
    if (draft.moveTo !== null && timesOwner !== null) {
      void moveOnPlan(
        queryClient,
        {
          serviceTypeId: timesOwner.serviceTypeId,
          planId: timesOwner.planId,
          from: { teamId, teamName: details.teamName },
          person: {
            planPersonId,
            personId: timesOwner.personId,
            name: person.name,
          },
        },
        draft.moveTo
      );
    }
  };

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (nextOpen) {
            onOpenChange(true);
          } else {
            closeAndSave();
          }
        }}
      >
        {open ? (
          <PlanPersonEditDialogBody
            {...details}
            person={person}
            planTimes={planTimes}
            draft={draft ?? saved}
            positionId={positionId}
            team={
              timesOwner === null || group === undefined
                ? null
                : { serviceTypeId: timesOwner.serviceTypeId, group }
            }
            canEditTimes={timesOwner !== null}
            onChange={setDraft}
            onReplace={
              // Someone about to move leaves this spot anyway.
              replaceable && (draft?.moveTo ?? null) === null
                ? () => {
                    closeAndSave();
                    setReplacing(true);
                  }
                : undefined
            }
            onUnschedule={() => {
              onOpenChange(false);
              setDraft(null);
              unscheduleWithUndo(
                queryClient,
                { planPersonId, context },
                person.name
              );
            }}
          />
        ) : null}
      </ResponsiveDialog>
      {replaceable ? (
        <ReplacePersonDialog
          open={replacing}
          onOpenChange={setReplacing}
          person={person}
          seat={seat}
        />
      ) : null}
    </>
  );
};
