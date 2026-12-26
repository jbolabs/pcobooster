import { formatWallTimeInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import { describeRosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import type {
  FilledPositionPerson,
  PlanTime,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, CircleAlert, Trash2 } from "lucide-react";
import { useState } from "react";

import {
  getPlanPersonStatusValue,
  STATUS_ITEMS,
  STATUS_TO_CODE,
} from "@/components/schedule/plan-person-status";
import type { PlanPersonStatusValue } from "@/components/schedule/plan-person-status";
import { formatPlanTimeRangeLabel } from "@/components/schedule/plan-time-display";
import { ReplacePersonDialog } from "@/components/schedule/replace-person-dialog";
import { SchedulingNotificationNote } from "@/components/schedule/scheduling-notification-mark";
import type { PickerSeat } from "@/components/schedule/seat-picker";
import { ScheduleStatusDot } from "@/components/schedule/status-dot";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { MiddleTruncate } from "@/components/ui/middle-truncate";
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
import { ReplayMask } from "@/lib/replay-mask";
import { saveAssignment } from "@/lib/schedule/save-assignment";
import { unscheduleWithUndo } from "@/lib/schedule/unschedule-with-undo";
import { canReplaceOn } from "@/lib/schedule/upcoming";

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
    <h3 className={selectionPickerSectionTitleClass}>Status</h3>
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
      <h3 className={selectionPickerSectionTitleClass}>Times</h3>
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

interface AssignmentDraft {
  status: PlanPersonStatusValue;
  timeIds: string[];
}

const PlanPersonEditDialogBody = ({
  person,
  conflict,
  teamName,
  positionName,
  planTimes,
  draft,
  canEditTimes,
  onChange,
  onReplace,
  onUnschedule,
}: Pick<
  PlanPersonEditDialogProps,
  "person" | "conflict" | "teamName" | "positionName" | "planTimes"
> & {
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
          <Trash2 className="size-4" aria-hidden />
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
  seat,
  ...details
}: PlanPersonEditDialogProps) => {
  const queryClient = useQueryClient();
  const saved: AssignmentDraft = {
    status: getPlanPersonStatusValue(person),
    timeIds: person.assignedTimeIds ?? [],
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
            canEditTimes={timesOwner !== null}
            onChange={setDraft}
            onReplace={
              replaceable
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
