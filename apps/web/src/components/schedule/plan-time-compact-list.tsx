import {
  isValidPlanTimeEdit,
  isValidPlanTimeRange,
} from "@pcobooster/planning-center-models/plan-time-edits";
import type { EditablePlanTime } from "@pcobooster/planning-center-models/plan-time-edits";
import type {
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import {
  planTimeClocks,
  planTimeDays,
  timeTypeOptions,
} from "@/components/schedule/plan-time-display";
import { PlanTimeEditDialog } from "@/components/schedule/plan-time-edit-dialog";
import { TimeActions } from "@/components/schedule/plan-time-row";
import type { TimesListProps } from "@/components/schedule/plan-time-row";
import { Item } from "@/components/ui/item";
import { timeAssignmentLabel } from "@/lib/time-assignment-label";
import { cn } from "@/lib/utils";

const TimeSummary = ({
  edit,
  nameMissing,
  assignmentGroups,
}: {
  edit: EditablePlanTime;
  /** Its name was cleared, so it can’t be saved yet. */
  nameMissing: boolean;
  assignmentGroups: TeamPositionGroup[] | undefined;
}) => {
  const { start, end } = planTimeClocks(edit);
  const type = timeTypeOptions.find(({ value }) => value === edit.timeType);
  const assigned =
    assignmentGroups === undefined
      ? null
      : timeAssignmentLabel(assignmentGroups, {
          teamIds: edit.assignedTeamIds,
          positionIds: edit.assignedPositionIds,
          planPersonIds: edit.assignedPlanPersonIds,
        });
  const details = [edit.name === "" ? null : type?.label, assigned].filter(
    Boolean
  );
  return (
    <>
      <span
        className={cn(
          "mr-2 w-18 shrink-0 text-right tabular-nums",
          !isValidPlanTimeRange(edit) && "text-destructive"
        )}
      >
        <span className="block font-medium">{start ?? "No time"}</span>
        {end === null ? null : (
          <span className="text-muted-foreground block">{end}</span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block font-medium wrap-break-word",
            nameMissing && "text-destructive"
          )}
        >
          {edit.name || (nameMissing ? "No name" : type?.label)}
        </span>
        {details.length === 0 ? null : (
          <span className="text-muted-foreground block">
            {details.join(" · ")}
          </span>
        )}
      </span>
    </>
  );
};

const TimeRow = ({
  busy,
  actions,
  onOpen,
  children,
}: {
  busy: boolean;
  actions: ReactNode;
  /** Null for someone who can’t change it. */
  onOpen: (() => void) | null;
  children: ReactNode;
}) => {
  const labelId = useId();
  return (
    <li
      aria-busy={busy}
      className="flex items-center gap-1 px-1.5 py-1 text-sm"
    >
      {onOpen === null ? (
        <Item size="row" className="min-w-0 flex-1 flex-nowrap items-start">
          {children}
        </Item>
      ) : (
        <Item
          size="row"
          className="min-w-0 flex-1 items-start"
          render={<button type="button" aria-labelledby={labelId} />}
          onClick={onOpen}
        >
          <span id={labelId} className="contents">
            {children}
          </span>
        </Item>
      )}
      {actions}
    </li>
  );
};

/** The plan's times where a row has no room for its fields: each opens a sheet with them. */
export const PlanTimeCompactList = ({
  entries,
  savingId,
  assignmentGroups,
  onEditChange,
  onPersist,
  onDelete,
  onRepeat,
}: Omit<TimesListProps, "onCommitEdit">) => {
  const [open, setOpen] = useState(false);
  // Kept while the sheet closes, so it doesn’t empty on its way out.
  const [openId, setOpenId] = useState<string | null>(null);
  const editing = entries.find(({ planTime }) => planTime.id === openId);
  const openTime = (planTime: PlanTime) => {
    setOpenId(planTime.id);
    setOpen(true);
  };

  return (
    <div className="@3xl:hidden">
      {planTimeDays(entries).map(({ day, entries: onDay }) => (
        <section key={day ?? "none"}>
          {day === null ? null : (
            <h3 className="text-muted-foreground border-hairline bg-muted/40 border-b px-3.5 py-1.5 text-xs font-medium">
              {day}
            </h3>
          )}
          <ul className="divide-hairline border-hairline divide-y border-b">
            {onDay.map(({ planTime, edit, canChange }) => (
              <TimeRow
                key={planTime.id}
                busy={savingId === planTime.id}
                onOpen={
                  canChange
                    ? () => {
                        openTime(planTime);
                      }
                    : null
                }
                actions={
                  canChange ? (
                    <TimeActions
                      name={edit.name || "Untitled time"}
                      saving={savingId === planTime.id}
                      canRepeat={isValidPlanTimeEdit(edit)}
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
                  ) : null
                }
              >
                <TimeSummary
                  edit={edit}
                  nameMissing={edit.name.trim() === "" && planTime.name !== ""}
                  assignmentGroups={assignmentGroups}
                />
              </TimeRow>
            ))}
          </ul>
        </section>
      ))}
      {editing === undefined ? null : (
        <PlanTimeEditDialog
          open={open}
          edit={editing.edit}
          assignmentGroups={assignmentGroups}
          onEditChange={(patch) => {
            onEditChange(editing.planTime, patch);
          }}
          onClose={() => {
            setOpen(false);
            onPersist(editing.planTime);
          }}
        />
      )}
    </div>
  );
};
