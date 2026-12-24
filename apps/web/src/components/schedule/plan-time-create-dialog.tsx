import {
  getInvalidPlanTimeEditMessage,
  isValidPlanTimeEdit,
} from "@pcobooster/planning-center-models/plan-time-edits";
import type { EditablePlanTime } from "@pcobooster/planning-center-models/plan-time-edits";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { useState } from "react";

import { PlanTimeFormFields } from "@/components/schedule/plan-time-form-fields";
import { Button } from "@/components/ui/button";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { Spinner } from "@/components/ui/spinner";

interface PlanTimeCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultEdit: EditablePlanTime;
  creating: boolean;
  assignmentGroups: TeamPositionGroup[];
  assignmentsLoading: boolean;
  onSave: (edit: EditablePlanTime) => Promise<boolean>;
}

interface PlanTimeCreateDialogFormProps {
  draft: EditablePlanTime;
  onDraftChange: (patch: Partial<EditablePlanTime>) => void;
  creating: boolean;
  assignmentGroups: TeamPositionGroup[];
  assignmentsLoading: boolean;
  onCancel: () => void;
  onSave: (edit: EditablePlanTime) => Promise<boolean>;
}

const PlanTimeCreateDialogForm = ({
  draft,
  onDraftChange,
  creating,
  assignmentGroups,
  assignmentsLoading,
  onCancel,
  onSave,
}: PlanTimeCreateDialogFormProps) => {
  const [saveError, setSaveError] = useState<string | null>(null);
  const valid = isValidPlanTimeEdit(draft);

  const handleSave = async () => {
    if (creating) {
      return;
    }
    if (!valid) {
      setSaveError(getInvalidPlanTimeEditMessage(draft));
      return;
    }

    setSaveError(null);
    await onSave(draft);
  };

  return (
    <>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>Add time</ResponsiveDialogTitle>
        <ResponsiveDialogDescription className="sr-only">
          Set the schedule and assignments for this plan time.
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>

      <div className="flex min-h-0 flex-col gap-4 max-md:overflow-y-auto max-md:overscroll-contain max-md:px-4 max-md:py-4">
        <PlanTimeFormFields
          idPrefix="plan-time-create"
          edit={draft}
          valid={valid}
          assignmentGroups={assignmentGroups}
          assignmentsLoading={assignmentsLoading}
          onEditChange={onDraftChange}
        />

        {saveError !== null && saveError !== "" ? (
          <p className="text-destructive text-sm">{saveError}</p>
        ) : null}
      </div>

      <ResponsiveDialogFooter>
        <Button
          type="button"
          variant="outline"

          disabled={creating}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="button"

          disabled={creating || !valid}
          onClick={() => {
            void handleSave();
          }}
        >
          {creating ? <Spinner /> : null}
          Save
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
};

export const PlanTimeCreateDialog = ({
  open,
  onOpenChange,
  defaultEdit,
  creating,
  assignmentGroups,
  assignmentsLoading,
  onSave,
}: PlanTimeCreateDialogProps) => {
  // Kept when a press outside closes the dialog; Cancel and a finished save start over.
  const [keptDraft, setKeptDraft] = useState<EditablePlanTime | null>(null);
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-md">
        {open ? (
          <PlanTimeCreateDialogForm
            draft={keptDraft ?? defaultEdit}
            onDraftChange={(patch) => {
              setKeptDraft((current) => ({
                ...(current ?? defaultEdit),
                ...patch,
              }));
            }}
            creating={creating}
            assignmentGroups={assignmentGroups}
            assignmentsLoading={assignmentsLoading}
            onCancel={() => {
              setKeptDraft(null);
              onOpenChange(false);
            }}
            onSave={async (edit) => {
              const saved = await onSave(edit);
              if (saved) {
                setKeptDraft(null);
              }
              return saved;
            }}
          />
        ) : null}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
