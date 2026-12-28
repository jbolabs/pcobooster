import { Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  isValidPlanTimeEdit,
  isValidPlanTimeRange,
} from "@pcobooster/planning-center-models/plan-time-edits";
import type { EditablePlanTime } from "@pcobooster/planning-center-models/plan-time-edits";
import type {
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { Ellipsis } from "lucide-react";

import {
  planTimeRangeParts,
  timeTypeOptions,
} from "@/components/schedule/plan-time-display";
import {
  PlanTimeAssignmentField,
  PlanTimeNameField,
  PlanTimeRangePopoverEditor,
} from "@/components/schedule/plan-time-form-fields";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { timeAssignmentLabel } from "@/lib/time-assignment-label";

/** A time as it reads now, with what was typed and not yet saved. */
export interface PlanTimeEntry {
  planTime: PlanTime;
  edit: EditablePlanTime;
  canChange: boolean;
}

export interface TimesListProps {
  entries: PlanTimeEntry[];
  savingId: string | null;
  assignmentGroups: TeamPositionGroup[] | undefined;
  onEditChange: (planTime: PlanTime, patch: Partial<EditablePlanTime>) => void;
  onCommitEdit: (planTime: PlanTime, patch: Partial<EditablePlanTime>) => void;
  onPersist: (planTime: PlanTime) => void;
  onDelete: (planTime: PlanTime) => void;
  /** Puts a time on the plans that follow; null when there are none. */
  onRepeat: ((planTime: PlanTime) => void) | null;
}

interface PlanTimeRowProps {
  planTimeId: string;
  edit: EditablePlanTime;
  valid: boolean;
  saving: boolean;
  assignmentGroups: TeamPositionGroup[] | undefined;
  onEditChange: (patch: Partial<EditablePlanTime>) => void;
  onCommitEdit: (patch: Partial<EditablePlanTime>) => void;
  onPersist: () => void;
  onDelete: () => void;
  /** Puts it on the plans that follow; null when there are none. */
  onRepeat: (() => void) | null;
}

/** One time in the plan, for someone who can’t change it. */
const PlanTimeReadRow = ({
  edit,
  assignmentGroups,
}: Pick<PlanTimeRowProps, "edit" | "assignmentGroups">) => {
  const { day, time } = planTimeRangeParts(edit);
  const type = timeTypeOptions.find(({ value }) => value === edit.timeType);
  const assigned =
    assignmentGroups === undefined
      ? null
      : timeAssignmentLabel(assignmentGroups, {
          teamIds: edit.assignedTeamIds,
          positionIds: edit.assignedPositionIds,
          planPersonIds: edit.assignedPlanPersonIds,
        });
  return (
    <li className="grid min-h-12 grid-cols-[18rem_minmax(0,1fr)_8rem_10rem] items-center gap-x-1 px-3.5 py-2.5 text-sm">
      <span className="flex flex-wrap gap-x-3 tabular-nums">
        {day === null ? null : (
          <span className="w-23 shrink-0 font-medium">{day}</span>
        )}
        <span className="text-muted-foreground">{time}</span>
      </span>
      <span className="font-medium">{edit.name || type?.label}</span>
      <span className="text-muted-foreground">
        {edit.name === "" ? null : type?.label}
      </span>
      <span className="text-muted-foreground min-w-0 truncate">{assigned}</span>
    </li>
  );
};

/** Delete, and with plans to come after this one, a menu that puts the time on those too. */
export const TimeActions = ({
  name,
  saving,
  canRepeat,
  onDelete,
  onRepeat,
}: Pick<PlanTimeRowProps, "saving" | "onDelete" | "onRepeat"> & {
  name: string;
  canRepeat: boolean;
}) =>
  onRepeat === null ? (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={`Delete ${name}`}
      disabled={saving}
      onClick={onDelete}
    >
      <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
    </Button>
  ) : (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`More for ${name}`}
            disabled={saving}
          />
        }
      >
        <Ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem disabled={!canRepeat} onClick={onRepeat}>
          Use on other plans
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

/** One time in the plan, edited in place: when, its name, its type, and who it's for. */
const PlanTimeRow = ({
  planTimeId,
  edit,
  valid,
  saving,
  assignmentGroups,
  onEditChange,
  onCommitEdit,
  onPersist,
  onDelete,
  onRepeat,
}: PlanTimeRowProps) => {
  const name = edit.name || "Untitled time";

  return (
    <li
      aria-label={name}
      aria-busy={saving}
      className="grid grid-cols-[18rem_minmax(0,1fr)_8rem_10rem_auto] items-center gap-1 px-1.5 py-1.5"
    >
      <PlanTimeRangePopoverEditor
        idPrefix={`plan-time-${planTimeId}-range`}
        edit={edit}
        invalid={!isValidPlanTimeRange(edit)}
        onEditChange={onEditChange}
        onCommitEdit={onCommitEdit}
        onPersist={onPersist}
      />
      <PlanTimeNameField
        aria-label="Name"
        variant="quiet"
        edit={edit}
        onEditChange={onEditChange}
        onCommitEdit={onCommitEdit}
      />
      <NativeSelect
        aria-label="Type"
        className="w-full"
        variant="quiet"
        value={edit.timeType}
        onChange={(event) => {
          const picked = timeTypeOptions.find(
            ({ value }) => value === event.target.value
          );
          if (picked !== undefined) {
            onCommitEdit({ timeType: picked.value });
          }
        }}
      >
        {timeTypeOptions.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <PlanTimeAssignmentField
        edit={edit}
        variant="quiet"
        groups={assignmentGroups}
        onCommitEdit={onCommitEdit}
      />
      <TimeActions
        name={name}
        saving={saving}
        canRepeat={valid}
        onDelete={onDelete}
        onRepeat={onRepeat}
      />
    </li>
  );
};

/** The plan's times with room to edit each in its row. */
export const PlanTimeWideList = ({
  entries,
  savingId,
  assignmentGroups,
  onEditChange,
  onCommitEdit,
  onPersist,
  onDelete,
  onRepeat,
}: TimesListProps) => (
  <ul className="divide-hairline divide-y @max-3xl:hidden">
    {entries.map(({ planTime, edit, canChange }) =>
      canChange ? (
        <PlanTimeRow
          key={planTime.id}
          planTimeId={planTime.id}
          edit={edit}
          valid={isValidPlanTimeEdit(edit)}
          saving={savingId === planTime.id}
          assignmentGroups={assignmentGroups}
          onEditChange={(patch) => {
            onEditChange(planTime, patch);
          }}
          onCommitEdit={(patch) => {
            onCommitEdit(planTime, patch);
          }}
          onPersist={() => {
            onPersist(planTime);
          }}
          onDelete={() => {
            onDelete(planTime);
          }}
          onRepeat={
            onRepeat === null
              ? null
              : () => {
                  onRepeat(planTime);
                }
          }
        />
      ) : (
        <PlanTimeReadRow
          key={planTime.id}
          edit={edit}
          assignmentGroups={assignmentGroups}
        />
      )
    )}
  </ul>
);
