import { UnfoldMoreIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { isValidPlanTimeRange } from "@pcobooster/planning-center-models/plan-time-edits";
import type { EditablePlanTime } from "@pcobooster/planning-center-models/plan-time-edits";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { format } from "date-fns";
import { useState } from "react";
import type { ReactNode } from "react";

import {
  formatCalendarDay,
  parseCalendarDay,
  planTimeRangeParts,
  timeTypeOptions,
} from "@/components/schedule/plan-time-display";
import { TimeAssignmentSelector } from "@/components/time-assignment-selector";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import {
  SelectionPickerOption,
  SelectionPickerShell,
} from "@/components/ui/selection-picker";
import { usePersistOnClosePopover } from "@/hooks/use-persist-on-close-popover";
import { currentDate } from "@/lib/clock";
import { cn } from "@/lib/utils";

interface DatePickerFieldProps {
  id: string;
  label: string;
  value: string;
  invalid?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (dateKey: string) => void;
  /** How many later dates come with this one. */
  more?: number;
  /** Shown under the calendar. */
  children?: ReactNode;
}

export const DatePickerField = ({
  id,
  label,
  value,
  invalid = false,
  open,
  onOpenChange,
  onChange,
  more = 0,
  children,
}: DatePickerFieldProps) => {
  const selectedDate = parseCalendarDay(value);
  const year = Number(format(selectedDate ?? currentDate(), "yyyy"));

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <ResponsivePopover open={open} onOpenChange={onOpenChange}>
        <ResponsivePopoverTrigger
          render={
            <Button
              type="button"
              variant="input"
              id={id}
              className="w-full justify-between"
              aria-invalid={invalid || undefined}
            />
          }
        >
          <span className="truncate">
            {selectedDate ? format(selectedDate, "MMM d, yyyy") : "Select date"}
            {more > 0 ? (
              <span className="text-muted-foreground"> and {more} more</span>
            ) : null}
          </span>
          <HugeiconsIcon
            icon={UnfoldMoreIcon}
            strokeWidth={2}
            className="text-muted-foreground size-4 shrink-0"
            aria-hidden
          />
        </ResponsivePopoverTrigger>
        <ResponsivePopoverContent
          title="Pick a date"
          className="w-auto overflow-hidden"
          align="start"
        >
          <Calendar
            mode="single"
            selected={selectedDate}
            captionLayout="dropdown"
            defaultMonth={selectedDate}
            // The dropdowns otherwise stop at this December.
            startMonth={new Date(year - 1, 0)}
            endMonth={new Date(year + 2, 11)}
            onSelect={(date) => {
              if (!date) {
                return;
              }
              onChange(formatCalendarDay(date));
              onOpenChange(false);
            }}
          />
          {children}
        </ResponsivePopoverContent>
      </ResponsivePopover>
    </Field>
  );
};

interface TimePickerFieldProps {
  id: string;
  label: string;
  value: string;
  invalid?: boolean;
  onChange: (value: string) => void;
}

const TimePickerField = ({
  id,
  label,
  value,
  invalid = false,
  onChange,
}: TimePickerFieldProps) => (
  <Field className="min-w-28 flex-1">
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    <Input
      type="time"
      id={id}
      value={value}
      aria-invalid={invalid || undefined}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  </Field>
);

interface PlanTimeRangeFieldsProps {
  idPrefix: string;
  edit: EditablePlanTime;
  invalid?: boolean;
  onEditChange: (patch: Partial<EditablePlanTime>) => void;
}

const PlanTimeRangeInlineFields = ({
  idPrefix,
  edit,
  invalid = false,
  onEditChange,
}: PlanTimeRangeFieldsProps) => {
  const [dateOpen, setDateOpen] = useState(false);
  const [endDateOpen, setEndDateOpen] = useState(false);
  const sameDay = !edit.endDate || edit.endDate === edit.startDate;

  return (
    <div className="flex flex-col gap-4" data-invalid={invalid || undefined}>
      <DatePickerField
        id={`${idPrefix}-date`}
        label="Date"
        value={edit.startDate}
        invalid={invalid}
        open={dateOpen}
        onOpenChange={setDateOpen}
        onChange={(dateKey) => {
          onEditChange({
            startDate: dateKey,
            endDate: edit.endDate || dateKey,
          });
        }}
      />

      <div className="flex flex-wrap gap-3">
        <TimePickerField
          id={`${idPrefix}-start-time`}
          label="Start"
          value={edit.startTime}
          invalid={invalid}
          onChange={(nextStartTime) => {
            onEditChange({ startTime: nextStartTime });
          }}
        />
        <TimePickerField
          id={`${idPrefix}-end-time`}
          label="End"
          value={edit.endTime}
          invalid={invalid}
          onChange={(nextEndTime) => {
            onEditChange({ endTime: nextEndTime });
          }}
        />
      </div>

      {sameDay ? null : (
        <DatePickerField
          id={`${idPrefix}-end-date`}
          label="End date"
          value={edit.endDate || edit.startDate}
          invalid={invalid}
          open={endDateOpen}
          onOpenChange={setEndDateOpen}
          onChange={(dateKey) => {
            onEditChange({ endDate: dateKey });
          }}
        />
      )}
    </div>
  );
};

interface PlanTimeFieldProps {
  id?: string;
  edit: EditablePlanTime;
  /** `quiet` sits in a row of times; `default` in a form. */
  variant?: "default" | "quiet";
  onCommitEdit: (patch: Partial<EditablePlanTime>) => void;
}

export const PlanTimeNameField = ({
  id,
  edit,
  variant,
  onEditChange,
  onCommitEdit,
  ...props
}: PlanTimeFieldProps & {
  onEditChange: (patch: Partial<EditablePlanTime>) => void;
  "aria-label"?: string;
}) => (
  <Input
    {...props}
    id={id}
    variant={variant}
    value={edit.name}
    placeholder="Untitled time"
    enterKeyHint="done"
    aria-invalid={edit.name.trim() === "" || undefined}
    onChange={(event) => {
      onEditChange({ name: event.target.value });
    }}
    onBlur={(event) => {
      onCommitEdit({ name: event.target.value });
    }}
    onKeyDown={(event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        event.currentTarget.blur();
      }
    }}
  />
);

const NO_GROUPS: TeamPositionGroup[] = [];

export const PlanTimeAssignmentField = ({
  edit,
  variant,
  groups,
  onCommitEdit,
}: PlanTimeFieldProps & {
  /** Undefined until the plan's teams load. */
  groups: TeamPositionGroup[] | undefined;
}) => (
  <TimeAssignmentSelector
    groups={groups ?? NO_GROUPS}
    known={groups !== undefined}
    variant={variant}
    value={{
      teamIds: edit.assignedTeamIds,
      positionIds: edit.assignedPositionIds,
      planPersonIds: edit.assignedPlanPersonIds,
    }}
    onChange={(assignment) => {
      onCommitEdit({
        assignedTeamIds: assignment.teamIds,
        assignedPositionIds: assignment.positionIds,
        assignedPlanPersonIds: assignment.planPersonIds,
      });
    }}
  />
);

interface PlanTimeRangePopoverEditorProps extends PlanTimeRangeFieldsProps {
  onCommitEdit: (patch: Partial<EditablePlanTime>) => void;
  onPersist: () => void;
}

export const PlanTimeRangePopoverEditor = ({
  idPrefix,
  edit,
  invalid = false,
  onEditChange,
  onCommitEdit,
  onPersist,
}: PlanTimeRangePopoverEditorProps) => {
  const [dateOpen, setDateOpen] = useState(false);
  const [endDateOpen, setEndDateOpen] = useState(false);
  const sameDay = !edit.endDate || edit.endDate === edit.startDate;
  const { day, time } = planTimeRangeParts(edit);
  const nestedPickerOpen = dateOpen || endDateOpen;

  const { open, handleOpenChange, contentRef } = usePersistOnClosePopover({
    onClose: () => {
      onPersist();
      setDateOpen(false);
      setEndDateOpen(false);
    },
    enterToClose: { disabled: nestedPickerOpen },
  });

  return (
    <ResponsivePopover
      open={open}
      onOpenChange={handleOpenChange}
      modal={false}
    >
      <ResponsivePopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            className="w-full justify-start max-[19rem]:h-auto max-[19rem]:pointer-coarse:h-auto"
            data-invalid={invalid || undefined}
            aria-label={`Edit time, ${[day, time].filter(Boolean).join(", ")}`}
            aria-expanded={open}
          />
        }
      >
        <span
          className={cn(
            "flex min-w-0 flex-wrap gap-x-3 text-left leading-tight tabular-nums max-[19rem]:py-1.5",
            invalid && "text-destructive"
          )}
        >
          {day === null ? null : <span className="w-23 shrink-0">{day}</span>}
          <span
            className={cn(
              "font-normal max-[19rem]:text-wrap min-[19rem]:truncate",
              !invalid && "text-muted-foreground"
            )}
          >
            {time}
          </span>
        </span>
      </ResponsivePopoverTrigger>

      <ResponsivePopoverContent
        title="Edit time"
        ref={contentRef}
        align="start"
        className="w-80"
      >
        <div className="p-3">
          <div
            className="flex flex-col gap-4"
            data-invalid={invalid || undefined}
          >
            <DatePickerField
              id={`${idPrefix}-date`}
              label="Date"
              value={edit.startDate}
              invalid={invalid}
              open={dateOpen}
              onOpenChange={setDateOpen}
              onChange={(dateKey) => {
                onCommitEdit({
                  startDate: dateKey,
                  endDate: edit.endDate || dateKey,
                });
              }}
            />

            <div className="flex flex-wrap gap-3">
              <TimePickerField
                id={`${idPrefix}-start-time`}
                label="Start"
                value={edit.startTime}
                invalid={invalid}
                onChange={(nextStartTime) => {
                  onEditChange({ startTime: nextStartTime });
                }}
              />
              <TimePickerField
                id={`${idPrefix}-end-time`}
                label="End"
                value={edit.endTime}
                invalid={invalid}
                onChange={(nextEndTime) => {
                  onEditChange({ endTime: nextEndTime });
                }}
              />
            </div>

            {sameDay ? null : (
              <DatePickerField
                id={`${idPrefix}-end-date`}
                label="End date"
                value={edit.endDate || edit.startDate}
                invalid={invalid}
                open={endDateOpen}
                onOpenChange={setEndDateOpen}
                onChange={(dateKey) => {
                  onCommitEdit({ endDate: dateKey });
                }}
              />
            )}
          </div>
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};

interface PlanTimeFormFieldsProps {
  idPrefix: string;
  edit: EditablePlanTime;
  assignmentGroups: TeamPositionGroup[] | undefined;
  onEditChange: (patch: Partial<EditablePlanTime>) => void;
}

/** Everything about a time, stacked for a dialog. */
export const PlanTimeFormFields = ({
  idPrefix,
  edit,
  assignmentGroups,
  onEditChange,
}: PlanTimeFormFieldsProps) => (
  <div className="flex flex-col gap-4">
    <PlanTimeRangeInlineFields
      idPrefix={idPrefix}
      edit={edit}
      invalid={!isValidPlanTimeRange(edit)}
      onEditChange={onEditChange}
    />

    <Field>
      <FieldLabel htmlFor={`${idPrefix}-name`}>Name</FieldLabel>
      <PlanTimeNameField
        id={`${idPrefix}-name`}
        edit={edit}
        onEditChange={onEditChange}
        onCommitEdit={onEditChange}
      />
    </Field>

    <Field>
      <FieldTitle>Type</FieldTitle>
      <SelectionPickerShell layout="segment">
        {timeTypeOptions.map((option) => (
          <SelectionPickerOption
            key={option.value}
            selected={edit.timeType === option.value}
            layout="segment"
            onClick={() => {
              onEditChange({ timeType: option.value });
            }}
          >
            {option.label}
          </SelectionPickerOption>
        ))}
      </SelectionPickerShell>
    </Field>

    <Field>
      <FieldTitle>Assignments</FieldTitle>
      <PlanTimeAssignmentField
        edit={edit}
        groups={assignmentGroups}
        onCommitEdit={onEditChange}
      />
    </Field>
  </div>
);
