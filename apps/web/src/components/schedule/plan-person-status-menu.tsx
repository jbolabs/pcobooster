import { useQueryClient } from "@tanstack/react-query";
import { Check, Trash2 } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import {
  getPlanPersonStatusMeta,
  STATUS_ITEMS,
  STATUS_TO_CODE,
} from "@/components/schedule/plan-person-status";
import type { PlanPersonStatusValue } from "@/components/schedule/plan-person-status";
import { ScheduleStatusDot } from "@/components/schedule/status-dot";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import { useUpdatePlanPersonStatus } from "@/hooks/use-update-plan-person-status";
import { unscheduleWithUndo } from "@/lib/schedule/unschedule-with-undo";

export type { PlanPersonStatusValue } from "@/components/schedule/plan-person-status";

export interface PlanPersonStatusMenuProps {
  planPersonId: string | null | undefined;
  currentStatus: PlanPersonStatusValue;
  serviceTypeId?: string | null;
  personId?: string | null;
  planId?: string | null;
  teamId?: string | null;
  positionId?: string | null;
  personName: string;
  /** What opens the menu, in place of the status button. */
  trigger?: ReactElement;
  /** More menu items, above Unschedule. */
  children?: ReactNode;
  onSuccess?: () => void;
  onError?: (message: string) => void;
}

export const PlanPersonStatusMenu = ({
  planPersonId,
  currentStatus,
  serviceTypeId,
  personId,
  planId,
  teamId,
  positionId,
  personName,
  trigger,
  children,
  onSuccess,
  onError,
}: PlanPersonStatusMenuProps) => {
  const queryClient = useQueryClient();
  const { isUpdating, handleUpdate } = useUpdatePlanPersonStatus({
    onSuccess,
    onError,
  });
  const currentItem = getPlanPersonStatusMeta(currentStatus);
  const context = { serviceTypeId, personId, planId, teamId, positionId };
  // Someone just assigned can't change until their assign lands.
  const isSaved = isSavedPlanPersonId(planPersonId);

  return (
    <DropdownMenu>
      {trigger === undefined ? (
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-icon="inline-start"
              className="shrink-0 max-sm:h-10"
              aria-label={`Change status: ${currentItem.label}`}
              disabled={!isSaved || isUpdating}
            />
          }
        >
          {isUpdating ? (
            <Spinner className="size-3.5" />
          ) : (
            <ScheduleStatusDot status={currentItem.status} aria-hidden />
          )}
          {currentItem.label}
        </DropdownMenuTrigger>
      ) : (
        <DropdownMenuTrigger
          disabled={!isSaved || isUpdating}
          render={trigger}
        />
      )}
      <DropdownMenuContent
        align={trigger === undefined ? "end" : "start"}
        className="w-40"
      >
        {STATUS_ITEMS.map(({ value, label, status }) => (
          <DropdownMenuItem
            key={value}
            disabled={currentStatus === value}
            onSelect={() => {
              handleUpdate(planPersonId, STATUS_TO_CODE[value], context);
            }}
          >
            <ScheduleStatusDot status={status} aria-hidden />
            <span className="flex-1">{label}</span>
            {currentStatus === value ? (
              <Check className="size-3.5 opacity-70" aria-hidden />
            ) : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator inset />
        {children}
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => {
            if (isSavedPlanPersonId(planPersonId)) {
              unscheduleWithUndo(
                queryClient,
                { planPersonId, context },
                personName
              );
            }
          }}
        >
          <Trash2 className="size-3.5" aria-hidden />
          <span className="flex-1">Unschedule</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
