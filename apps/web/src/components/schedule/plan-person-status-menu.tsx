import { Check, Ellipsis, Trash } from "@pcobooster/ui/icons";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
  /** Items used now and then, in a menu of their own at the end. */
  more?: ReactNode;
  /** Declines them in place of a plain status change, for a page they then leave. */
  onDecline?: () => void;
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
  more,
  onDecline,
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
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const wasOpen = useRef(false);

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next, { event }) => {
        // A row can be dragged, so it opens once the mouse lets go without moving it.
        if (!(next && trigger !== undefined && event.type === "mousedown")) {
          setOpen(next);
        }
      }}
    >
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
        // Stays enabled while a change saves, so it can take focus back from the menu.
        <DropdownMenuTrigger
          ref={triggerRef}
          disabled={!isSaved}
          render={trigger}
          onPointerDown={() => {
            wasOpen.current = open;
          }}
          onClick={() => {
            if (!wasOpen.current) {
              setOpen(true);
            }
            wasOpen.current = false;
          }}
        />
      )}
      <DropdownMenuContent
        align={trigger === undefined ? "end" : "start"}
        className="w-40"
        // Without a trigger to return to, the menu would focus whoever was changed last.
        // `keepFocusNearby` picks the closest control instead.
        finalFocus={
          trigger === undefined ? undefined : () => triggerRef.current !== null
        }
      >
        {STATUS_ITEMS.map(({ value, label, status }) => (
          <DropdownMenuItem
            key={value}
            disabled={isUpdating || currentStatus === value}
            onSelect={() => {
              if (value === "declined" && onDecline !== undefined) {
                onDecline();
                return;
              }
              handleUpdate(planPersonId, STATUS_TO_CODE[value], context);
            }}
          >
            {/* As wide as the icons below, so every label starts on one line. */}
            <span className="flex size-3.5 shrink-0 items-center justify-center">
              <ScheduleStatusDot status={status} aria-hidden />
            </span>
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
          disabled={isUpdating}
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
          <Trash className="size-3.5" aria-hidden />
          <span className="flex-1">Unschedule</span>
        </DropdownMenuItem>
        {more === undefined ? null : (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Ellipsis className="size-3.5" aria-hidden />
              More
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-44">
              {more}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
