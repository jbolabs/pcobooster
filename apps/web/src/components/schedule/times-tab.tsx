import type { PlanControls } from "@pcobooster/planning-center-models/access";
import {
  buildEditablePlanTime,
  isValidPlanTimeEdit,
} from "@pcobooster/planning-center-models/plan-time-edits";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { useHotkey } from "@tanstack/react-hotkeys";
import { Clock3, Plus, Undo2 } from "lucide-react";
import { useState } from "react";

import { LoadErrorAlert } from "@/components/load-error";
import { PageScrollArea } from "@/components/page-shell";
import { QueryDataBoundary } from "@/components/query-data-boundary";
import { PlanTimeCreateDialog } from "@/components/schedule/plan-time-create-dialog";
import {
  PlanTimeReadRow,
  PlanTimeRow,
} from "@/components/schedule/plan-time-row";
import { RepeatTimeDialog } from "@/components/schedule/repeat-time-dialog";
import { TimesTabSkeleton } from "@/components/schedule/schedule-skeletons";
import { ShortcutButton } from "@/components/schedule/shortcut-button";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Panel, PanelBody, PanelHeading } from "@/components/ui/panel";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { usePlansAfter } from "@/hooks/use-plans-after";
import { useRevealOnLoad } from "@/hooks/use-reveal-on-load";
import { useTimesTabController } from "@/hooks/use-times-tab-controller";
import { UNDO_HOTKEY } from "@/lib/app-hotkeys";
import { outsideTextFields } from "@/lib/outside-text-fields";
import { cn } from "@/lib/utils";

interface TimesTabProps {
  serviceTypeId: string | null;
  planId: string | null;
  seriesId: string | null;
}

interface TimesPanelProps {
  planTimes: PlanTime[];
  edits: ReturnType<typeof useTimesTabController>["edits"];
  timeZone: string;
  teamPositionGroups: ReturnType<
    typeof useTimesTabController
  >["teamPositionGroups"];
  savingId: string | null;
  creating: boolean;
  canManageTimes: boolean;
  canChangeTime: PlanControls["canChangeTime"];
  canUndo: boolean;
  onUndo: () => void;
  onAddTime: () => void;
  onEditChange: ReturnType<typeof useTimesTabController>["updateEdit"];
  onCommitEdit: ReturnType<typeof useTimesTabController>["commitEdit"];
  onPersist: ReturnType<typeof useTimesTabController>["persistIfChanged"];
  onDelete: ReturnType<typeof useTimesTabController>["removePlanTime"];
  onRepeat: ((planTime: PlanTime) => void) | null;
}

const TimesPanel = ({
  planTimes,
  edits,
  timeZone,
  teamPositionGroups,
  savingId,
  creating,
  canManageTimes,
  canChangeTime,
  canUndo,
  onUndo,
  onAddTime,
  onEditChange,
  onCommitEdit,
  onPersist,
  onDelete,
  onRepeat,
}: TimesPanelProps) => (
  <Panel>
    <PanelHeading
      icon={<Clock3 />}
      title={planTimes.length === 1 ? "1 time" : `${planTimes.length} times`}
      action={
        canChangeTime("rehearsal") ? (
          <div className="flex items-center gap-1">
            <ShortcutButton
              label="Undo"
              binding={UNDO_HOTKEY}
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Undo"
                  disabled={!canUndo}
                  onClick={onUndo}
                />
              }
            >
              <Undo2 />
            </ShortcutButton>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={creating || !canManageTimes}
              onClick={onAddTime}
            >
              <Plus aria-hidden data-icon="inline-start" />
              Add time
            </Button>
          </div>
        ) : null
      }
    />
    <PanelBody render={<ul />}>
      {planTimes.map((planTime) => {
        const edit =
          edits[planTime.id] ??
          buildEditablePlanTime(planTime, timeZone, teamPositionGroups);
        if (!canChangeTime(planTime.timeType)) {
          return (
            <PlanTimeReadRow
              key={planTime.id}
              edit={edit}
              assignmentGroups={teamPositionGroups}
            />
          );
        }

        return (
          <PlanTimeRow
            key={planTime.id}
            planTimeId={planTime.id}
            edit={edit}
            valid={isValidPlanTimeEdit(edit)}
            saving={savingId === planTime.id}
            assignmentGroups={teamPositionGroups}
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
        );
      })}
    </PanelBody>
  </Panel>
);

const TimesTabContent = ({
  serviceTypeId,
  planId,
  seriesId,
}: TimesTabProps) => {
  const {
    planTimes,
    planTimesQuery,
    edits,
    timeZone,
    teamPositionsQuery,
    teamPositionGroups,
    isLoading,
    savingId,
    creating,
    addTimeOpen,
    setAddTimeOpen,
    canManageTimes,
    defaultNewPlanTimeEdit,
    updateEdit,
    commitEdit,
    persistIfChanged,
    removePlanTime,
    canUndo,
    undoLastChange,
    createPlanTimeFromEdit,
    openAddTime,
  } = useTimesTabController({ serviceTypeId, planId, seriesId });
  const { canChangeTime } = usePlanControls(serviceTypeId);
  // Works from a dropdown just changed, which `ignoreInputs` would skip.
  useHotkey(UNDO_HOTKEY, outsideTextFields(undoLastChange), {
    enabled: canUndo && !addTimeOpen,
    ignoreInputs: false,
    preventDefault: false,
    requireReset: true,
  });
  const revealClassName = useRevealOnLoad(isLoading);
  const { plan, later } = usePlansAfter(serviceTypeId, planId);
  const [repeating, setRepeating] = useState<PlanTime | null>(null);

  const panelProps = {
    planTimes,
    edits,
    timeZone,
    teamPositionGroups,
    savingId,
    creating,
    canManageTimes,
    canChangeTime,
    canUndo,
    onUndo: undoLastChange,
    onAddTime: openAddTime,
    onEditChange: updateEdit,
    onCommitEdit: commitEdit,
    onPersist: persistIfChanged,
    onDelete: removePlanTime,
    onRepeat: later.length === 0 ? null : setRepeating,
  };

  const addTimeDialog = (
    <PlanTimeCreateDialog
      open={addTimeOpen}
      onOpenChange={setAddTimeOpen}
      defaultEdit={defaultNewPlanTimeEdit}
      creating={creating}
      assignmentGroups={teamPositionGroups}
      onSave={createPlanTimeFromEdit}
    />
  );

  if (planTimesQuery.data === undefined && planTimesQuery.error !== null) {
    return (
      <QueryDataBoundary query={planTimesQuery} title="Couldn’t load times">
        {null}
      </QueryDataBoundary>
    );
  }

  if (isLoading) {
    return (
      <>
        <TimesTabSkeleton />
        {addTimeDialog}
      </>
    );
  }

  if (planTimes.length === 0) {
    return (
      <QueryDataBoundary
        query={planTimesQuery}
        title="Couldn’t refresh times"
        className="min-h-0 flex-1"
      >
        <div className="flex min-h-0 flex-1 items-center justify-center px-4 pb-6">
          <Empty className="max-w-sm">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Clock3 />
              </EmptyMedia>
              <EmptyTitle>No times yet</EmptyTitle>
            </EmptyHeader>
            {canChangeTime("rehearsal") ? (
              <Button
                type="button"
                size="sm"
                disabled={creating || !canManageTimes}
                onClick={openAddTime}
              >
                Add time
              </Button>
            ) : null}
          </Empty>
        </div>
        {addTimeDialog}
      </QueryDataBoundary>
    );
  }

  return (
    <>
      <PageScrollArea>
        <div className={cn("flex flex-col gap-3 pt-1", revealClassName)}>
          {teamPositionGroups === undefined &&
          teamPositionsQuery.error !== null ? (
            <LoadErrorAlert
              title="Couldn’t load who’s assigned"
              error={teamPositionsQuery.error}
              retrying={teamPositionsQuery.isFetching}
              onRetry={() => {
                void teamPositionsQuery.refetch();
              }}
            />
          ) : null}
          <QueryDataBoundary
            query={planTimesQuery}
            title="Couldn’t refresh times"
          >
            <TimesPanel {...panelProps} />
          </QueryDataBoundary>
        </div>
      </PageScrollArea>
      {addTimeDialog}
      {plan === null || serviceTypeId === null ? null : (
        <RepeatTimeDialog
          source={repeating}
          plan={plan}
          times={planTimes}
          later={later}
          serviceTypeId={serviceTypeId}
          onClose={() => {
            setRepeating(null);
          }}
        />
      )}
    </>
  );
};

export const TimesTab = (props: TimesTabProps) => (
  <TimesTabContent key={`${props.serviceTypeId}:${props.planId}`} {...props} />
);
