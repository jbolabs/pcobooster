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
import { openSlotCount } from "@pcobooster/planning-center-models/open-seats";
import { canTakeOver } from "@pcobooster/planning-center-models/person-openings";
import type {
  FilledPositionPerson,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import type {
  WeekAssignment,
  WeekPerson,
} from "@pcobooster/planning-center-models/weeks-people";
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
import { moveOnPlan } from "@/lib/schedule/move-on-plan";
import { replaceWithUndo } from "@/lib/schedule/unschedule-with-undo";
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

/** Whether someone can be dropped on another open position of their team the same day. */
const canMoveTo = (
  { week: from, position: held, person: { personId } }: DraggedPerson,
  { week, position }: WeekSpot,
  person: FilledPositionPerson | null
): boolean =>
  person === null &&
  week.plan.id === from.plan.id &&
  position.teamId === held.teamId &&
  position.id !== held.id &&
  openSlotCount(position) > 0 &&
  canReplaceOn({ dateKey: week.dateKey, position }) &&
  position.filledPeople?.some((filled) => filled.personId === personId) !==
    true;

/**
 * Lets a mouse drag someone's week to another date, position or person inside this. Everyone else, and
 * everyone on a phone, has the Replace window for the same thing.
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
          <div className="bg-popover flex min-h-10 w-max max-w-64 cursor-grabbing items-center gap-2 rounded-lg px-1.5 py-1 shadow-lg">
            <Avatar size="sm">
              <AvatarImage
                src={dragged.person.photoThumbnailUrl ?? undefined}
                alt=""
              />
              <AvatarFallback>
                {getInitials(dragged.person.name)}
              </AvatarFallback>
            </Avatar>
            <span className="flex min-w-0 flex-col pr-1">
              <span className="truncate text-sm font-medium">
                <ReplayMask>{dragged.person.name}</ReplayMask>
              </span>
              <span className="text-muted-foreground text-xs">
                {dragged.position.name}
              </span>
            </span>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
};

/** Lights up while whoever is dragged can be dropped here; `onDrop` is null while they can't. */
const DropArea = ({
  id,
  onDrop,
  className,
  children,
}: {
  id: string;
  onDrop: (() => void) | null;
  className?: string;
  children: ReactNode;
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id,
    disabled: onDrop === null,
  });
  useDndMonitor({
    onDragEnd: ({ over }) => {
      if (over?.id === id) {
        onDrop?.();
      }
    },
  });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-lg",
        className,
        onDrop !== null && "bg-muted/60",
        onDrop !== null && isOver && "bg-muted ring-ring ring-2"
      )}
    >
      {children}
    </div>
  );
};

/** Gives whoever is dragged another date. */
const useChangeDate = () => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  return (
    serviceTypeId: string,
    { week, position, person }: DraggedPerson,
    change: DateChange
  ) => {
    void changeDate(
      queryClient,
      {
        serviceTypeId,
        planId: week.plan.id,
        dateKey: week.dateKey,
        position,
        person,
      },
      change,
      orgTimeZone
    );
  };
};

/**
 * Somewhere to drop someone: on `person` to trade dates, or on the open spot, that day or another,
 * when it is null.
 */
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
  const change = useChangeDate();
  const state = use(WeeksDragContext);
  const dragged = state?.dragged ?? null;
  const dropFor = (): (() => void) | null => {
    if (state === null || dragged === null) {
      return null;
    }
    const { serviceTypeId, groupsByPlanId } = state;
    if (canMoveTo(dragged, spot, person)) {
      return () => {
        void moveOnPlan(
          queryClient,
          {
            serviceTypeId,
            planId: dragged.week.plan.id,
            from: dragged.position,
            person: dragged.person,
          },
          spot.position
        );
      };
    }
    const dateChange = changeFor(dragged, spot, person, groupsByPlanId);
    return dateChange === null
      ? null
      : () => {
          change(serviceTypeId, dragged, dateChange);
        };
  };
  return (
    <DropArea
      id={`${spot.week.plan.id}:${spot.position.id}:${person?.planPersonId ?? "open"}`}
      onDrop={dropFor()}
    >
      {children}
    </DropArea>
  );
};

/** One person's week, where the view has a row for each person. */
export interface PersonWeek {
  readonly week: WeekPlan;
  readonly person: WeekPerson;
  readonly assignments: readonly WeekAssignment[];
  /** The positions they are on the roster for. */
  readonly positionIds: ReadonlySet<string>;
  readonly awayIds: ReadonlySet<string> | undefined;
}

/** Their own open date, or the one the other person has, for whoever is dragged to have instead. */
const changeInRow = (
  dragged: DraggedPerson,
  { week, person, assignments, awayIds }: PersonWeek,
  groupsByPlanId: ReadonlyMap<string, Groups>
): DateChange | null => {
  const spots =
    person.id === dragged.person.personId
      ? (week.groups ?? []).flatMap(({ positions }) =>
          positions.map((position) => ({ position, person: null }))
        )
      : assignments;
  for (const { position, person: scheduled } of spots) {
    const change = changeFor(
      dragged,
      { week, position, awayIds },
      scheduled,
      groupsByPlanId
    );
    if (change !== null) {
      return change;
    }
  }
  return null;
};

const canHandTo = (
  { week, position }: DraggedPerson,
  target: PersonWeek,
  groupsByPlanId: ReadonlyMap<string, Groups>
): boolean =>
  week.plan.id === target.week.plan.id &&
  target.awayIds?.has(target.person.id) === false &&
  canReplaceOn({ dateKey: week.dateKey, position }) &&
  canTakeOver(
    groupsByPlanId.get(week.plan.id) ?? [],
    position,
    target.person.id,
    target.positionIds
  );

/**
 * Somewhere to drop someone's week: on someone else that week to hand it over, or on another week
 * to change the date.
 */
export const PersonWeekDrop = ({
  teamId,
  target,
  children,
}: {
  teamId: string;
  target: PersonWeek;
  children: ReactNode;
}) => {
  const queryClient = useQueryClient();
  const change = useChangeDate();
  const state = use(WeeksDragContext);
  const { week, person } = target;
  const dropFor = (): (() => void) | null => {
    if (state === null || state.dragged === null) {
      return null;
    }
    const { serviceTypeId, dragged, groupsByPlanId } = state;
    if (canHandTo(dragged, target, groupsByPlanId)) {
      const { position, person: replaced } = dragged;
      return () => {
        replaceWithUndo(
          queryClient,
          {
            slot: {
              serviceTypeId,
              planId: week.plan.id,
              teamId: position.teamId,
              teamName: position.teamName ?? "",
              positionId: position.id,
              positionName: position.name,
            },
            person: {
              id: person.id,
              fullName: person.name,
              photoThumbnailUrl: person.photoThumbnailUrl,
            },
            replaced,
          },
          replaced.name
        );
      };
    }
    const dateChange = changeInRow(dragged, target, groupsByPlanId);
    return dateChange === null
      ? null
      : () => {
          change(serviceTypeId, dragged, dateChange);
        };
  };
  return (
    <DropArea
      id={`${teamId}:${person.id}:${week.plan.id}`}
      onDrop={dropFor()}
      className="min-h-10"
    >
      {children}
    </DropArea>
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
