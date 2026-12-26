import {
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  useDndMonitor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { dateChangeTo } from "@pcobooster/planning-center-models/date-changes";
import type { DateChange } from "@pcobooster/planning-center-models/date-changes";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type {
  FilledPositionPerson,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { createContext, use, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import type { WeekPlan } from "@/hooks/use-weeks";
import { ReplayMask } from "@/lib/replay-mask";
import { changeDate } from "@/lib/schedule/change-date";
import { canReplaceOn } from "@/lib/schedule/upcoming";

type Groups = WeekPlan["groups"];

/** One position on one week, and who is away then. */
export interface WeekSpot {
  readonly week: WeekPlan;
  readonly position: TeamPosition;
  readonly awayIds: ReadonlySet<string> | undefined;
}

interface DraggedPerson extends WeekSpot {
  readonly person: FilledPositionPerson & { personId: string };
}

interface WeeksDragState {
  readonly serviceTypeId: string;
  /** Every team on each plan, by plan id, also ones the table leaves out. */
  readonly groupsByPlanId: ReadonlyMap<string, Groups>;
  readonly dragged: DraggedPerson | null;
  readonly drag: (person: DraggedPerson) => void;
}

const WeeksDragContext = createContext<WeeksDragState | null>(null);

/** The change dropping someone on a spot makes; null where they can't go. */
const changeFor = (
  dragged: DraggedPerson,
  { week, position, awayIds }: WeekSpot,
  person: FilledPositionPerson | null,
  groupsByPlanId: ReadonlyMap<string, Groups>
): DateChange | null => {
  if (
    !canReplaceOn({ dateKey: dragged.week.dateKey, position }) ||
    !canReplaceOn({ dateKey: week.dateKey, position }) ||
    awayIds?.has(dragged.person.personId) === true ||
    dragged.awayIds?.has(person?.personId ?? "") === true
  ) {
    return null;
  }
  return dateChangeTo({
    from: {
      planId: dragged.week.plan.id,
      groups: groupsByPlanId.get(dragged.week.plan.id) ?? [],
      position: dragged.position,
      personId: dragged.person.personId,
    },
    to: {
      planId: week.plan.id,
      dateKey: week.dateKey,
      groups: groupsByPlanId.get(week.plan.id) ?? [],
      position,
      person,
    },
  });
};

/**
 * Lets a mouse drag someone to another week inside this. Everyone else, and everyone on a phone,
 * has "Change date" in the Replace window for the same thing.
 */
export const WeeksDrag = ({
  serviceTypeId,
  weeks,
  disabled,
  children,
}: {
  serviceTypeId: string;
  weeks: readonly WeekPlan[];
  disabled: boolean;
  children: ReactNode;
}) => {
  const [dragged, setDragged] = useState<DraggedPerson | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } })
  );
  const value = useMemo(
    () => ({
      serviceTypeId,
      groupsByPlanId: new Map(
        weeks.map(({ plan, groups }) => [plan.id, groups])
      ),
      dragged,
      drag: setDragged,
    }),
    [serviceTypeId, weeks, dragged]
  );
  const stop = () => {
    setDragged(null);
  };
  return (
    <DndContext
      // Only near the edges, so the weeks don’t slide away on the way to one.
      autoScroll={{ threshold: { x: 0.06, y: 0.1 } }}
      collisionDetection={pointerWithin}
      sensors={sensors}
      onDragCancel={stop}
      onDragEnd={stop}
    >
      <WeeksDragContext value={disabled ? null : value}>
        {children}
      </WeeksDragContext>
      <DragOverlay zIndex={60} dropAnimation={null}>
        {dragged === null ? null : (
          <div className="bg-popover flex min-h-10 w-fit cursor-grabbing items-center gap-2 rounded-lg px-1.5 py-1 shadow-lg">
            <Avatar size="sm">
              <AvatarImage
                src={dragged.person.photoThumbnailUrl ?? undefined}
                alt=""
              />
              <AvatarFallback>
                {getInitials(dragged.person.name)}
              </AvatarFallback>
            </Avatar>
            <span className="pr-1 text-sm font-medium">
              <ReplayMask>{dragged.person.name}</ReplayMask>
            </span>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
};

/** Somewhere to drop someone: on `person` to trade dates, or on the open spot when it is null. */
export const WeekDrop = ({
  spot,
  person,
  children,
}: {
  spot: WeekSpot;
  person: FilledPositionPerson | null;
  children: ReactNode;
}) => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const state = use(WeeksDragContext);
  const dragged = state?.dragged ?? null;
  const change =
    state === null || dragged === null
      ? null
      : changeFor(dragged, spot, person, state.groupsByPlanId);
  const id = `${spot.week.plan.id}:${spot.position.id}:${person?.planPersonId ?? "open"}`;
  const { setNodeRef, isOver } = useDroppable({
    id,
    disabled: change === null,
  });
  useDndMonitor({
    onDragEnd: ({ over }) => {
      if (over?.id !== id || state === null) {
        return;
      }
      if (dragged !== null && change !== null) {
        void changeDate(
          queryClient,
          {
            serviceTypeId: state.serviceTypeId,
            planId: dragged.week.plan.id,
            dateKey: dragged.week.dateKey,
            position: dragged.position,
            person: dragged.person,
          },
          change,
          orgTimeZone
        );
      }
    },
  });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-lg",
        change !== null && "bg-muted/60",
        change !== null && isOver && "bg-muted ring-ring ring-2"
      )}
    >
      {children}
    </div>
  );
};

/** Someone who can be picked up and dropped on another week. */
export const DraggablePerson = ({
  spot,
  person,
  children,
}: {
  spot: WeekSpot;
  person: FilledPositionPerson;
  children: ReactNode;
}) => {
  const state = use(WeeksDragContext);
  const { personId, planPersonId } = person;
  const id = `person:${planPersonId}`;
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id,
    disabled:
      state === null ||
      !isNonEmptyString(personId) ||
      !isSavedPlanPersonId(planPersonId) ||
      !canReplaceOn({ dateKey: spot.week.dateKey, position: spot.position }),
  });
  useDndMonitor({
    onDragStart: ({ active }) => {
      if (active.id === id && isNonEmptyString(personId)) {
        state?.drag({ ...spot, person: { ...person, personId } });
      }
    },
  });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      className={cn(isDragging && "opacity-50")}
    >
      {children}
    </div>
  );
};
