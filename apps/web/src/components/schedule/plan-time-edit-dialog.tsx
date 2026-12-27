import {
  getInvalidPlanTimeEditMessage,
  isValidPlanTimeEdit,
} from "@pcobooster/planning-center-models/plan-time-edits";
import type { EditablePlanTime } from "@pcobooster/planning-center-models/plan-time-edits";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";

import { PlanTimeFormFields } from "@/components/schedule/plan-time-form-fields";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";

/** Everything about one time; closing it saves. */
export const PlanTimeEditDialog = ({
  open,
  edit,
  assignmentGroups,
  onEditChange,
  onClose,
}: {
  open: boolean;
  edit: EditablePlanTime;
  assignmentGroups: TeamPositionGroup[] | undefined;
  onEditChange: (patch: Partial<EditablePlanTime>) => void;
  onClose: () => void;
}) => {
  const valid = isValidPlanTimeEdit(edit);
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
    >
      <ResponsiveDialogContent className="sm:max-w-md">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Edit time</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <div className="flex min-h-0 flex-col gap-4 max-md:overflow-y-auto max-md:overscroll-contain max-md:px-4">
          <PlanTimeFormFields
            idPrefix="plan-time-edit"
            edit={edit}
            assignmentGroups={assignmentGroups}
            onEditChange={onEditChange}
          />
          {valid ? null : (
            <p role="alert" className="text-destructive text-sm">
              {getInvalidPlanTimeEditMessage(edit)}
            </p>
          )}
        </div>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
