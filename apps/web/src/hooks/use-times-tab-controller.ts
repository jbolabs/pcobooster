import { failureMessage } from "@pcobooster/client/product-client";
import {
  buildCreatePlanTimeRequest,
  buildDefaultNewPlanTimeEdit,
  buildEditablePlanTime,
  buildPlanTimePatch,
  getInvalidPlanTimeEditMessage,
  isValidPlanTimeEdit,
  planTimeEditHasChanges,
} from "@pcobooster/planning-center-models/plan-time-edits";
import type { EditablePlanTime } from "@pcobooster/planning-center-models/plan-time-edits";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { startTransition, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { useDoubleClickGuard } from "@/hooks/use-double-click-guard";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanTimes } from "@/hooks/use-plan-times";
import { invalidateCandidateHistoryQueries } from "@/hooks/use-schedule-cache-optimism";
import { useTeamPositions } from "@/hooks/use-team-positions";
import {
  dismissFailedSave,
  isWorthRetrying,
  showFailedSave,
} from "@/lib/failed-save-toast";
import { isWaiting } from "@/lib/is-waiting";
import {
  savedPlanDetails,
  savedPlanTimes,
  savedTeamPositions,
} from "@/lib/plan-cache";
import { lastTimeUndo } from "@/lib/plan-time-history";
import type { TimeChange } from "@/lib/plan-time-history";
import { newerPlanTimeEdit } from "@/lib/plan-time-newer-edit";
import { queryKeys } from "@/lib/query-keys";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
import { putBack } from "@/lib/schedule/put-back";
import { rememberOwnTime, rememberOwnTimeRemoval } from "@/lib/seen-times";
import { productClient } from "@/product-client";

interface UseTimesTabControllerProps {
  serviceTypeId: string | null;
  planId: string | null;
  seriesId: string | null;
}

const emptyPlanTimes: PlanTime[] = [];

export const useTimesTabController = ({
  serviceTypeId,
  planId,
  seriesId,
}: UseTimesTabControllerProps) => {
  const queryClient = useQueryClient();
  const timeZone = useOrganizationTimeZone();
  const planTimesQuery = usePlanTimes(serviceTypeId, planId);
  const teamPositionsQuery = useTeamPositions(serviceTypeId, planId, seriesId);
  // Hidden here rather than in the cache, so a refetch during the undo window can't show them.
  const [heldIds, setHeldIds] = useState<ReadonlySet<string>>(new Set());
  const isNewPress = useDoubleClickGuard();
  const planTimes = useMemo(
    () =>
      (planTimesQuery.data ?? emptyPlanTimes).filter(
        ({ id }) => !heldIds.has(id)
      ),
    [planTimesQuery.data, heldIds]
  );
  const [edits, setEdits] = useState<Record<string, EditablePlanTime>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  /** Read as a change is made, before the page has drawn that an earlier one is saving. */
  const savesInFlight = useRef<string[]>([]);
  const lastSent = useRef(new Map<string, EditablePlanTime>());
  const [changes, setChanges] = useState<readonly TimeChange[]>([]);
  const [creating, setCreating] = useState(false);
  const [addTimeOpen, setAddTimeOpen] = useState(false);

  const canManageTimes =
    serviceTypeId !== null &&
    serviceTypeId !== "" &&
    planId !== null &&
    planId !== "";

  const editableTime = (planTime: PlanTime) =>
    buildEditablePlanTime(planTime, timeZone, teamPositionsQuery.data);
  const remember = (change: TimeChange) => {
    setChanges((current) => [...current, change]);
  };

  const planTimesQueryKey = queryKeys.planTimes(serviceTypeId, planId);

  const invalidateRelatedPlanTimeQueries = async () => {
    if (!canManageTimes) {
      return;
    }
    savedPlanTimes.clear();
    savedPlanDetails.clear();
    savedTeamPositions.clear();
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.plans(serviceTypeId),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.teamPositions(serviceTypeId, planId, seriesId),
      }),
      invalidateCandidateHistoryQueries(queryClient),
    ]);
  };

  const refetchPlanTimes = async () => {
    await queryClient.refetchQueries({
      queryKey: planTimesQueryKey,
      type: "active",
    });
  };

  const invalidatePlanTimeQueries = async () => {
    if (!canManageTimes) {
      return;
    }
    await invalidateRelatedPlanTimeQueries();
    await refetchPlanTimes();
  };

  const persistPlanTime = async (
    planTime: PlanTime,
    edit: EditablePlanTime,
    isUndo = false
  ) => {
    if (!canManageTimes) {
      return;
    }
    const isSaving = savesInFlight.current.includes(planTime.id);
    const field = `plan-time:${planTime.id}`;
    dismissFailedSave(field);
    /** Lets go of what was sent, and keeps what was typed since. */
    const settleEdit = (answered: EditablePlanTime) => {
      setEdits((current) =>
        Object.fromEntries(
          Object.entries(current).flatMap(([id, latest]) => {
            const newer =
              id === planTime.id
                ? newerPlanTimeEdit(latest, edit, answered)
                : latest;
            return newer === null ? [] : [[id, newer]];
          })
        )
      );
    };
    // A change taken back while it is saving has to be sent again.
    if (
      !isSaving &&
      !planTimeEditHasChanges(planTime, edit, timeZone, teamPositionsQuery.data)
    ) {
      settleEdit(edit);
      return;
    }
    if (!isValidPlanTimeEdit(edit)) {
      return;
    }

    const saved = editableTime(planTime);
    const from = isSaving
      ? (lastSent.current.get(planTime.id) ?? saved)
      : saved;
    lastSent.current.set(planTime.id, edit);
    setSavingId(planTime.id);
    savesInFlight.current.push(planTime.id);
    try {
      const patch = buildPlanTimePatch(
        planTime,
        edit,
        timeZone,
        teamPositionsQuery.data
      );
      const answer = await productClient.run((api) =>
        api.planTimes.update({
          params: { planTimeId: planTime.id, serviceTypeId, planId },
          payload: {
            name: patch.name,
            timeType: patch.time_type,
            startsAt: patch.starts_at,
            endsAt: patch.ends_at,
            assignedTeamIds: patch.assigned_team_ids,
            assignedPositionIds: patch.assigned_position_ids,
            assignedPlanPersonIds: patch.assigned_plan_person_ids,
            clearedPlanPersonIds: patch.cleared_plan_person_ids,
          },
        })
      );
      rememberOwnTime(planId, answer);
      if (!isUndo) {
        remember({ kind: "edit", timeId: planTime.id, from, to: edit });
      }
      await invalidatePlanTimeQueries();
      settleEdit(edit);
    } catch (error) {
      const failure =
        error instanceof Error ? error : new Error("Couldn’t save the time.");
      if (!isWorthRetrying(failure)) {
        // Planning Center refused it, so the row goes back to what is saved.
        settleEdit(saved);
      }
      showFailedSave({
        field,
        name: `“${planTime.name || "Untitled time"}”`,
        error: failure,
        onRetry: () => {
          void persistPlanTime(planTime, edit, isUndo);
        },
      });
    }
    savesInFlight.current.splice(savesInFlight.current.indexOf(planTime.id), 1);
    setSavingId(null);
  };

  const createPlanTimeFromEdit = async (
    edit: EditablePlanTime
  ): Promise<boolean> => {
    if (!canManageTimes || creating || !isValidPlanTimeEdit(edit)) {
      return false;
    }

    setCreating(true);
    try {
      await queryClient.cancelQueries({ queryKey: planTimesQueryKey });
      const request = buildCreatePlanTimeRequest(edit, timeZone);
      const created = await productClient.run((api) =>
        api.planTimes.create({
          params: { serviceTypeId, planId },
          payload: {
            name: request.name,
            timeType: request.time_type,
            startsAt: request.starts_at,
            endsAt: request.ends_at,
            assignedTeamIds: request.assigned_team_ids,
            assignedPositionIds: request.assigned_position_ids,
          },
        })
      );
      rememberOwnTime(planId, created);
      queryClient.setQueryData<PlanTime[]>(
        planTimesQueryKey,
        (current = emptyPlanTimes) => {
          if (current.some((time) => time.id === created.id)) {
            return current;
          }
          return [...current, created];
        }
      );
      remember({ kind: "add", timeId: created.id });
      await invalidateRelatedPlanTimeQueries();
      setAddTimeOpen(false);
      setCreating(false);
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error
          ? failureMessage(error, "Couldn’t add the time.")
          : "Couldn’t add the time."
      );
      setCreating(false);
      return false;
    }
  };

  const showAgain = (planTimeId: string) => {
    setHeldIds(
      (current) => new Set([...current].filter((id) => id !== planTimeId))
    );
  };

  const deletePlanTime = async (planTime: PlanTime) => {
    if (!canManageTimes) {
      return;
    }
    await queryClient.cancelQueries({ queryKey: planTimesQueryKey });
    const before =
      queryClient.getQueryData<PlanTime[]>(planTimesQueryKey) ?? emptyPlanTimes;
    queryClient.setQueryData<PlanTime[]>(planTimesQueryKey, (current) =>
      current?.filter(({ id }) => id !== planTime.id)
    );
    // Before it is answered, or a page opened meanwhile reports it as someone else's.
    rememberOwnTimeRemoval(planId, planTime.id);
    try {
      await productClient.run((api) =>
        api.planTimes.delete({
          params: { planTimeId: planTime.id, serviceTypeId, planId },
        })
      );
      // Again, in case a page read the old list meanwhile.
      rememberOwnTimeRemoval(planId, planTime.id);
      await invalidateRelatedPlanTimeQueries();
    } catch (error) {
      queryClient.setQueryData<PlanTime[]>(planTimesQueryKey, (current) =>
        putBack(before, current ?? emptyPlanTimes, planTime.id)
      );
      rememberOwnTime(planId, planTime);
      showAgain(planTime.id);
      toast.error(
        error instanceof Error
          ? failureMessage(error, "Couldn’t delete the time.")
          : "Couldn’t delete the time."
      );
    }
  };

  /** Takes the time off right away; the toast can bring it back. */
  const removePlanTime = (planTime: PlanTime, isUndo = false) => {
    if (!canManageTimes) {
      return;
    }
    setHeldIds((current) => new Set([...current, planTime.id]));
    const restore = holdWithUndo(
      `plan-time:${planTime.id}`,
      `Deleted “${planTime.name || "Untitled time"}”`,
      async (undone) => {
        const comesBack = await undone;
        setChanges((current) =>
          current.filter(
            ({ kind, timeId }) => kind !== "remove" || timeId !== planTime.id
          )
        );
        if (comesBack) {
          showAgain(planTime.id);
          return;
        }
        await deletePlanTime(planTime);
      }
    );
    if (restore !== null && !isUndo) {
      remember({ kind: "remove", timeId: planTime.id, restore });
    }
  };

  const updateEdit = (planTime: PlanTime, patch: Partial<EditablePlanTime>) => {
    setEdits((current) => ({
      ...current,
      [planTime.id]: {
        ...(current[planTime.id] ?? editableTime(planTime)),
        ...patch,
      },
    }));
  };

  const commitEdit = (planTime: PlanTime, patch: Partial<EditablePlanTime>) => {
    const nextEdit = {
      ...(edits[planTime.id] ?? editableTime(planTime)),
      ...patch,
    };
    setEdits((current) => ({
      ...current,
      [planTime.id]: nextEdit,
    }));
    startTransition(async () => {
      await persistPlanTime(planTime, nextEdit);
    });
  };

  const persistIfChanged = (planTime: PlanTime) => {
    const edit = edits[planTime.id];
    if (edit === undefined) {
      return;
    }
    if (
      !planTimeEditHasChanges(planTime, edit, timeZone, teamPositionsQuery.data)
    ) {
      return;
    }
    if (!isValidPlanTimeEdit(edit)) {
      toast.error(getInvalidPlanTimeEditMessage(edit));
      return;
    }
    startTransition(async () => {
      await persistPlanTime(planTime, edit);
    });
  };

  // While a save is on its way, what there is to take back isn't settled.
  const nextUndo =
    savingId === null
      ? lastTimeUndo(
          changes,
          new Map(
            planTimes.map((time) => [
              time.id,
              edits[time.id] ?? editableTime(time),
            ])
          )
        )
      : null;

  const undoLastChange = () => {
    if (nextUndo === null) {
      return;
    }
    const { undo, rest } = nextUndo;
    setChanges(rest);
    if (undo.kind === "remove") {
      undo.restore();
      return;
    }
    const planTime = planTimes.find(({ id }) => id === undo.timeId);
    if (planTime === undefined) {
      return;
    }
    if (undo.kind === "add") {
      removePlanTime(planTime, true);
      return;
    }
    setEdits((current) => ({ ...current, [planTime.id]: undo.edit }));
    startTransition(async () => {
      await persistPlanTime(planTime, undo.edit, true);
    });
  };

  const openAddTime = () => {
    setAddTimeOpen(true);
  };

  const defaultNewPlanTimeEdit = useMemo(
    () => buildDefaultNewPlanTimeEdit(planTimes, timeZone),
    [planTimes, timeZone]
  );

  return {
    planTimes,
    planTimesQuery,
    edits,
    timeZone,
    teamPositionsQuery,
    teamPositionGroups: teamPositionsQuery.data,
    isLoading: isWaiting(planTimesQuery),
    savingId,
    creating,
    addTimeOpen,
    setAddTimeOpen,
    canManageTimes,
    defaultNewPlanTimeEdit,
    updateEdit,
    commitEdit,
    persistIfChanged,
    removePlanTime: (planTime: PlanTime) => {
      // The next row slides under the pointer, so a double click must not take it too.
      if (isNewPress()) {
        removePlanTime(planTime);
      }
    },
    canUndo: nextUndo !== null,
    undoLastChange,
    createPlanTimeFromEdit,
    openAddTime,
  };
};
