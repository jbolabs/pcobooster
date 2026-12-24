import { Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { EditablePlanTime } from "@pcobooster/planning-center-models/plan-time-edits";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { useState } from "react";

import { timeTypeOptions } from "@/components/schedule/plan-time-display";
import {
  PlanTimeAssignmentField,
  PlanTimeNameField,
  PlanTimeRangePopoverEditor,
} from "@/components/schedule/plan-time-form-fields";
import { Button } from "@/components/ui/button";
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

interface PlanTimeRowProps {
  planTimeId: string;
  edit: EditablePlanTime;
  valid: boolean;
  saving: boolean;
  assignmentGroups: TeamPositionGroup[];
  assignmentsLoading: boolean;
  deleting: boolean;
  onEditChange: (patch: Partial<EditablePlanTime>) => void;
  onCommitEdit: (patch: Partial<EditablePlanTime>) => void;
  onPersist: () => void;
  onDelete: () => Promise<void>;
}

/** One time in the plan, edited in place: when, its name, its type, and who it's for. */
export const PlanTimeRow = ({
  planTimeId,
  edit,
  valid,
  saving,
  assignmentGroups,
  assignmentsLoading,
  deleting,
  onEditChange,
  onCommitEdit,
  onPersist,
  onDelete,
}: PlanTimeRowProps) => {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const name = edit.name || "Untitled time";

  return (
    <li
      aria-label={name}
      aria-busy={saving}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-2 py-2 @3xl:grid-cols-[18rem_minmax(0,1fr)_8rem_10rem_auto] @3xl:gap-1 @3xl:py-1.5"
    >
      <PlanTimeRangePopoverEditor
        idPrefix={`plan-time-${planTimeId}-range`}
        edit={edit}
        invalid={!valid}
        onEditChange={onEditChange}
        onCommitEdit={onCommitEdit}
        onPersist={onPersist}
      />
      <div className="@3xl:order-last">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Delete ${name}`}
          disabled={saving || deleting}
          onClick={() => {
            setDeleteOpen(true);
          }}
        >
          <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
        </Button>
      </div>
      <div className="@max-3xl:col-span-full">
        <PlanTimeNameField
          aria-label="Name"
          variant="quiet"
          edit={edit}
          valid={valid}
          onEditChange={onEditChange}
          onCommitEdit={onCommitEdit}
        />
      </div>
      <div className="col-span-full grid grid-cols-2 gap-2 @3xl:contents">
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
          loading={assignmentsLoading}
          onCommitEdit={onCommitEdit}
        />
      </div>

      <DeleteConfirmationDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onConfirm={async () => {
          await onDelete();
          setDeleteOpen(false);
        }}
        isPending={deleting}
        itemLabel={edit.name || "this time"}
        title="Delete time?"
        description="Remove this time from the plan? Any assignments tied to it will also lose this time."
        confirmLabel="Delete time"
      />
    </li>
  );
};
