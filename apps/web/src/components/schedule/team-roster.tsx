import {
  closestCenter,
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import {
  horizontalListSortingStrategy,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import {
  openBeyondDeclines,
  openSlotCount,
  usesRoster,
} from "@pcobooster/planning-center-models/open-seats";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import { getSchedulingNotificationState } from "@pcobooster/planning-center-models/scheduling-notifications";
import type { SlotRef } from "@pcobooster/planning-center-models/scheduling-notifications";
import type {
  FilledPositionPerson,
  PlanTime,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import {
  countUsuallyOpen,
  isUsuallyLeftOpen,
  usuallyOpenPart,
} from "@pcobooster/planning-center-models/usual-staffing";
import {
  CalendarDays,
  ChevronDown,
  GripVertical,
  Mail,
  Plus,
  UserPlus,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import { AddPositionPopover } from "@/components/schedule/add-position-popover";
import type { AddPosition } from "@/components/schedule/add-position-popover";
import { AvatarStatus } from "@/components/schedule/avatar-status";
import {
  DeclinedPersonContent,
  ReplaceDeclined,
} from "@/components/schedule/declined-person";
import {
  collectPlanAssignments,
  otherPlanAssignments,
} from "@/components/schedule/plan-assignments";
import type { PlanAssignment } from "@/components/schedule/plan-assignments";
import { PlanPersonEditDialog } from "@/components/schedule/plan-person-edit-dialog";
import { getPlanPersonStatusValue } from "@/components/schedule/plan-person-status";
import {
  PositionPickerIcon,
  TeamPickerIcon,
} from "@/components/schedule/position-picker-icon";
import { RosterConflictLine } from "@/components/schedule/roster-conflict-line";
import { TeamRosterSkeleton } from "@/components/schedule/schedule-skeletons";
import { UnsentNotificationMark } from "@/components/schedule/scheduling-notification-mark";
import { SeatPicker } from "@/components/schedule/seat-picker";
import type { PickerSeat } from "@/components/schedule/seat-picker";
import { teamRosterLayoutClassNames } from "@/components/schedule/team-roster-layout";
import type { TeamRosterLayout } from "@/components/schedule/team-roster-layout";
import { UsuallyOpenToggle } from "@/components/schedule/usually-open-toggle";
import { ScreenfulFirst } from "@/components/screenful-first";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { DragHandle } from "@/components/ui/drag-handle";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { HoverLabel } from "@/components/ui/hover-card";
import { Item } from "@/components/ui/item";
import {
  Panel,
  PanelBody,
  PanelHeader,
  PanelRows,
  PanelTitle,
} from "@/components/ui/panel";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useIsReturn } from "@/hooks/use-is-return";
import { useLineupColumnOrder } from "@/hooks/use-lineup-column-order";
import { useIsMobile } from "@/hooks/use-mobile";
import { useRevealOnLoad } from "@/hooks/use-reveal-on-load";
import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import { dragHandleAccessibility } from "@/lib/drag-handle-keys";
import {
  applyLineupColumnOrder,
  reorderLineupColumnIds,
} from "@/lib/lineup-column-order";
import { ReplayMask } from "@/lib/replay-mask";
import { isUpcoming } from "@/lib/schedule/upcoming";
import {
  sortableDropAnimation,
  sortableMotion,
  sortableTransition,
} from "@/lib/sortable-motion";
import { cn } from "@/lib/utils";

/**
 * `row` lays teams side by side in one row that scrolls sideways (Lineup);
 * `stack` puts them in one column (Assign's position list, and phones).
 */

interface SelectedSlot {
  teamId: string | null;
  positionId: string | null;
}

/** What the roster needs from the plan, shared by every panel and row. */
interface RosterContext {
  assignments: ReadonlyMap<string, PlanAssignment[]>;
  /** People who may not make it, by person id. */
  conflicts: ReadonlyMap<string, RosterConflict>;
  serviceTypeId: string | null;
  planId: string | null;
  seriesId: string | null;
  /** The plan's sort instant, while it is still ahead: only then can a decline be covered. */
  upcomingDateKey: string | null;
  planTimes: PlanTime[];
  selected: SelectedSlot | null;
  /**
   * `edit` opens a person's assignment; `select` opens their position, for
   * lists whose selected position already shows its people beside it.
   */
  personAction: "edit" | "select";
  onSelectPosition: (slot: SlotRef) => void;
  getSlotIntentProps?: GetIntentPrefetchProps<SlotRef>;
  onAddPosition?: AddPosition;
  groups: readonly TeamPositionGroup[];
}

/**
 * Position on the left, its people beside it, so the names line up down the team. Large text on a
 * phone puts them under it, or their names would be cut to a few letters.
 */
const rosterRowsClassName =
  "grid grid-cols-[minmax(0,4fr)_minmax(0,5fr)] items-start max-[19rem]:grid-cols-1";
const rosterPeopleClassName = "flex min-w-0 flex-col";
const rosterRowClassName = "min-h-10";

const getStatusDotStatus = (
  person: FilledPositionPerson
): "confirmed" | "scheduled" | "declined" => {
  const status = getPlanPersonStatusValue(person);
  return status === "declined" ? "declined" : status;
};

const isUnsent = (person: FilledPositionPerson) =>
  getSchedulingNotificationState(person.notification) === "unsent";

const STATUS_LABELS = {
  scheduled: "Pending",
  declined: "Declined",
} as const;

const ASSIGNMENT_STATUS_LABELS = {
  confirmed: "confirmed",
  scheduled: "pending",
} as const;

const describeOtherAssignments = (assignments: readonly PlanAssignment[]) =>
  `Also on ${assignments
    .map(
      ({ positionName, status }) =>
        `${positionName} · ${ASSIGNMENT_STATUS_LABELS[status]}`
    )
    .join(", ")}`;

const describePerson = (
  person: FilledPositionPerson,
  otherAssignments: readonly PlanAssignment[]
) => {
  const status = getStatusDotStatus(person);
  return [
    status === "confirmed" ? undefined : STATUS_LABELS[status].toLowerCase(),
    otherAssignments.length > 0
      ? describeOtherAssignments(otherAssignments).toLowerCase()
      : undefined,
    isUnsent(person) ? "not notified yet" : undefined,
  ]
    .filter(Boolean)
    .map((part) => `, ${part}`)
    .join("");
};

const PersonRowContent = ({
  person,
  otherAssignments,
  conflict,
  labelId,
  positionName,
}: {
  person: FilledPositionPerson;
  otherAssignments: readonly PlanAssignment[];
  conflict?: RosterConflict;
  /** Names the row's button: the person, then what their dots and marks show. */
  labelId: string;
  /** Read before the name where the row opens the position. */
  positionName?: string;
}) => {
  const status = getStatusDotStatus(person);
  const avatar = (
    <Avatar>
      <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
      <AvatarFallback>{getInitials(person.name)}</AvatarFallback>
    </Avatar>
  );

  return (
    <>
      {otherAssignments.length > 0 ? (
        <HoverLabel
          label={describeOtherAssignments(otherAssignments)}
          side="bottom"
          trigger={<span className="inline-flex shrink-0 rounded-full" />}
        >
          <AvatarStatus status={status} alsoScheduled>
            {avatar}
          </AvatarStatus>
        </HoverLabel>
      ) : (
        <AvatarStatus status={status}>{avatar}</AvatarStatus>
      )}
      <span id={labelId} className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn(
            "truncate text-sm",
            status === "declined" && "text-muted-foreground line-through"
          )}
        >
          {positionName === undefined ? null : (
            <span className="sr-only">{`${positionName}: `}</span>
          )}
          {/* The name is text, not an `aria-label`, which session replay would record unmasked. */}
          <ReplayMask>{person.name}</ReplayMask>
          <span className="sr-only">
            {describePerson(person, otherAssignments)}
          </span>
        </span>
        <RosterConflictLine conflict={conflict} />
      </span>
      {isUnsent(person) ? <UnsentNotificationMark /> : null}
    </>
  );
};

const EditablePersonRow = ({
  context,
  person,
  otherAssignments,
  slot,
}: {
  context: RosterContext;
  person: FilledPositionPerson;
  otherAssignments: readonly PlanAssignment[];
  slot: SlotRef;
}) => {
  const [editOpen, setEditOpen] = useState(false);
  const labelId = useId();
  const conflict = context.conflicts.get(person.personId ?? "");

  return (
    <>
      <Item
        size="row"
        className={rosterRowClassName}
        render={
          <button
            type="button"
            // Someone just assigned can't be edited until their assign lands.
            disabled={!isSavedPlanPersonId(person.planPersonId)}
            aria-labelledby={labelId}
          />
        }
        onClick={() => {
          setEditOpen(true);
        }}
      >
        <PersonRowContent
          person={person}
          otherAssignments={otherAssignments}
          conflict={conflict}
          labelId={labelId}
        />
      </Item>
      <PlanPersonEditDialog
        person={person}
        conflict={conflict}
        teamName={slot.teamName}
        positionName={slot.positionName}
        planTimes={context.planTimes}
        open={editOpen}
        onOpenChange={setEditOpen}
        serviceTypeId={context.serviceTypeId}
        planId={context.planId}
        seriesId={context.seriesId}
        teamId={slot.teamId}
        positionId={slot.positionId}
      />
    </>
  );
};

/** A person whose row opens their position. */
const SelectPersonRow = ({
  person,
  otherAssignments,
  positionName,
  selectProps,
}: {
  person: FilledPositionPerson;
  otherAssignments: readonly PlanAssignment[];
  positionName: string;
  selectProps: { onClick: () => void };
}) => {
  const labelId = useId();
  return (
    <Item
      size="row"
      className={rosterRowClassName}
      render={
        <button type="button" aria-labelledby={labelId} {...selectProps} />
      }
    >
      <PersonRowContent
        person={person}
        otherAssignments={otherAssignments}
        labelId={labelId}
        positionName={positionName}
      />
    </Item>
  );
};

/** Each decline nobody has covered; on `edit` lists, one tap picks a replacement. */
const DeclinedRows = ({
  context: { personAction, planId, serviceTypeId, upcomingDateKey },
  position,
  selectProps,
}: {
  context: RosterContext;
  position: TeamPosition;
  selectProps: { onClick: () => void };
}) => {
  if (upcomingDateKey === null || serviceTypeId === null || planId === null) {
    return null;
  }
  return position.declinedPeople?.map((person) => (
    <li key={person.planPersonId}>
      {personAction === "edit" ? (
        <ReplaceDeclined
          person={person}
          className={rosterRowClassName}
          seat={{ serviceTypeId, planId, dateKey: upcomingDateKey, position }}
        />
      ) : (
        <Item
          size="row"
          className={rosterRowClassName}
          render={
            <button
              type="button"
              aria-label={`${position.name}, declined. Choose a replacement`}
              {...selectProps}
            />
          }
        >
          <DeclinedPersonContent person={person} />
        </Item>
      )}
    </li>
  ));
};

const OpenSlotsRow = ({
  openCount,
  label,
  seat,
  title,
  selectProps,
}: {
  openCount: number;
  label: string;
  /** Opens the people who could take it, best first; null goes to the whole list instead. */
  seat: PickerSeat | null;
  title: string;
  selectProps: { onClick: () => void };
}) => {
  const content = (
    <>
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full border border-dashed",
          openCount > 0
            ? "border-status-declined/50 text-status-declined"
            : "border-muted-foreground/40 text-muted-foreground"
        )}
      >
        <UserPlus className="size-3.5" aria-hidden />
      </span>
      <span
        className={cn(
          "text-sm tabular-nums",
          openCount > 0
            ? "text-status-declined font-medium"
            : "text-muted-foreground"
        )}
      >
        {openCount > 1 ? `${openCount} open` : null}
        {openCount === 1 ? "Open" : null}
        {openCount === 0 ? "No one yet" : null}
      </span>
    </>
  );
  return seat === null ? (
    <Item
      size="row"
      className={rosterRowClassName}
      render={<button type="button" aria-label={label} {...selectProps} />}
    >
      {content}
    </Item>
  ) : (
    <SeatPicker
      seat={seat}
      title={title}
      label={label}
      className={rosterRowClassName}
    >
      {content}
    </SeatPicker>
  );
};

/** The seat to pick someone for in place: on `edit` lists, for a plan ahead with a roster. */
const pickerSeatFor = (
  { personAction, planId, serviceTypeId, upcomingDateKey }: RosterContext,
  position: TeamPosition
): PickerSeat | null =>
  personAction === "edit" &&
  planId !== null &&
  serviceTypeId !== null &&
  upcomingDateKey !== null &&
  usesRoster(position)
    ? { serviceTypeId, planId, dateKey: upcomingDateKey, position }
    : null;

const PositionRows = ({
  context,
  teamId,
  teamName,
  position,
}: {
  context: RosterContext;
  teamId: string;
  teamName: string;
  position: TeamPosition;
}) => {
  const people = position.filledPeople ?? [];
  const showsDeclines =
    context.upcomingDateKey !== null && position.declinedPeople !== undefined;
  const openCount = showsDeclines
    ? openBeyondDeclines(position)
    : openSlotCount(position);
  const isTemporaryPosition =
    !!position.source && position.source !== "team_position";
  const active =
    context.selected?.teamId === teamId &&
    context.selected.positionId === position.id;
  const rowRef = useRef<HTMLLIElement>(null);
  const slot: SlotRef = {
    teamId,
    teamName,
    positionId: position.id,
    positionName: position.name,
    source: position.source,
  };
  const selectProps = {
    ...context.getSlotIntentProps?.(slot),
    onClick: () => {
      context.onSelectPosition(slot);
    },
  };
  const selectLabel =
    context.personAction === "select"
      ? position.name
      : `Find people for ${position.name}`;

  // Keep the selected position in view when it changes or the list first opens.
  useEffect(() => {
    if (active) {
      rowRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [active]);

  return (
    <PanelRows
      className={rosterRowsClassName}
      render={<li ref={rowRef} />}
      data-active={active || undefined}
      aria-current={active || undefined}
    >
      <Item
        size="row"
        render={
          <button type="button" aria-label={selectLabel} {...selectProps} />
        }
      >
        <PositionPickerIcon positionName={position.name} teamName={teamName} />
        <span
          className={cn(
            "line-clamp-2 min-w-0 flex-1 text-sm font-medium",
            isTemporaryPosition && "italic"
          )}
        >
          {position.name}
        </span>
      </Item>
      <ul className={rosterPeopleClassName}>
        {people.map((person) => {
          const otherAssignments = otherPlanAssignments(
            context.assignments,
            person,
            { teamId, positionId: position.id }
          );
          return (
            <li key={person.planPersonId}>
              {context.personAction === "edit" ? (
                <EditablePersonRow
                  context={context}
                  person={person}
                  otherAssignments={otherAssignments}
                  slot={slot}
                />
              ) : (
                <SelectPersonRow
                  person={person}
                  otherAssignments={otherAssignments}
                  positionName={position.name}
                  selectProps={selectProps}
                />
              )}
            </li>
          );
        })}
        <DeclinedRows
          context={context}
          position={position}
          selectProps={selectProps}
        />
        {openCount > 0 || (people.length === 0 && !showsDeclines) ? (
          <li>
            <OpenSlotsRow
              openCount={openCount}
              seat={pickerSeatFor(context, position)}
              title={position.name}
              label={
                openCount > 0
                  ? `Fill ${openCount} open ${position.name} ${openCount === 1 ? "slot" : "slots"}`
                  : selectLabel
              }
              selectProps={selectProps}
            />
          </li>
        ) : null}
      </ul>
    </PanelRows>
  );
};

const TeamPanel = ({
  group,
  context,
  collapsed,
  onToggle,
  dragHandleAttributes,
  dragHandleListeners,
  place,
  onMove,
}: {
  group: TeamPositionGroup;
  context: RosterContext;
  collapsed: boolean;
  onToggle: (teamId: string) => void;
  dragHandleAttributes?: ReturnType<typeof useSortable>["attributes"];
  dragHandleListeners?: ReturnType<typeof useSortable>["listeners"];
  /** Where the team is, such as "2 of 4". */
  place?: string;
  onMove?: (offset: -1 | 1) => void;
}) => {
  const unsentCount = group.positions.reduce(
    (sum, position) =>
      sum + (position.filledPeople ?? []).filter(isUnsent).length,
    0
  );
  const openCount = group.positions.reduce(
    (sum, position) => sum + openSlotCount(position),
    0
  );
  const open = !collapsed;
  const [showsUsuallyOpen, setShowsUsuallyOpen] = useState(false);
  const {
    groups,
    serviceTypeId,
    onAddPosition: handleAddPosition,
    onSelectPosition: handleSelect,
  } = context;
  const isSelected = ({ id }: TeamPosition) =>
    context.selected?.teamId === group.teamId &&
    context.selected.positionId === id;
  // The selected position never hides, in a collapsed team or among those usually left open.
  const listed = group.positions.flatMap((position) =>
    isUsuallyLeftOpen(position)
      ? ((isSelected(position) ? usuallyOpenPart(position) : null) ?? [])
      : [position]
  );
  const usuallyOpen = group.positions.filter(
    (position) =>
      (position.usuallyOpenCount ?? 0) > 0 &&
      !(isSelected(position) && isUsuallyLeftOpen(position))
  );
  const selectedWhileCollapsed = collapsed
    ? listed.find(isSelected)
    : undefined;
  const renderPosition = (position: TeamPosition) => (
    <PositionRows
      key={position.id}
      context={context}
      teamId={group.teamId}
      teamName={group.teamName}
      position={position}
    />
  );

  return (
    <Panel>
      <Collapsible
        open={open}
        onOpenChange={() => {
          onToggle(group.teamId);
        }}
      >
        <PanelHeader className="group/team-header items-stretch">
          {dragHandleListeners ? (
            <DragHandle
              size="sm"
              {...dragHandleAttributes}
              {...dragHandleListeners}
              aria-label={`Reorder ${group.teamName}, ${place}`}
              onMove={onMove}
            />
          ) : null}
          <CollapsibleTrigger
            nativeButton
            render={
              <Item
                size="row"
                className="min-w-0 flex-1"
                render={
                  <button type="button" aria-label={`${group.teamName} team`} />
                }
              />
            }
          >
            <TeamPickerIcon teamName={group.teamName} />
            <h2 className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight">
              {group.teamName}
            </h2>
            {collapsed && openCount > 0 ? (
              <span className="text-status-declined text-xs font-medium tabular-nums">
                {openCount} open
              </span>
            ) : null}
            {unsentCount > 0 ? (
              <HoverLabel
                label={`${unsentCount} not notified yet. Send the emails in Planning Center.`}
                side="bottom"
                trigger={
                  <Badge
                    variant="outline"
                    aria-label={`${unsentCount} not notified`}
                  />
                }
              >
                <Mail aria-hidden />
                {unsentCount}
              </HoverLabel>
            ) : null}
            <ChevronDown
              className={cn(
                "text-muted-foreground size-3.5 shrink-0 opacity-60",
                collapsed && "-rotate-90"
              )}
            />
          </CollapsibleTrigger>
        </PanelHeader>
        {selectedWhileCollapsed ? (
          <PanelBody render={<ul />}>
            {renderPosition(selectedWhileCollapsed)}
          </PanelBody>
        ) : null}
        <CollapsibleContent>
          <PanelBody render={<ul />}>
            {listed.map(renderPosition)}
            {usuallyOpen.length === 0 ? null : (
              <PanelRows render={<li />}>
                <UsuallyOpenToggle
                  count={countUsuallyOpen(usuallyOpen)}
                  open={showsUsuallyOpen}
                  onToggle={() => {
                    setShowsUsuallyOpen((shown) => !shown);
                  }}
                />
              </PanelRows>
            )}
            {showsUsuallyOpen
              ? usuallyOpen.flatMap((position) => {
                  const part = usuallyOpenPart(position);
                  return part === null ? [] : [renderPosition(part)];
                })
              : null}
            {handleAddPosition !== undefined && serviceTypeId !== null ? (
              <PanelRows render={<li />}>
                <AddPositionPopover
                  serviceTypeId={serviceTypeId}
                  groups={groups}
                  team={group}
                  onAddPosition={handleAddPosition}
                  onSelectPosition={handleSelect}
                  trigger={
                    <Item
                      size="row"
                      className="min-h-9"
                      render={
                        <button
                          type="button"
                          aria-label={`Add ${group.teamName} position`}
                        />
                      }
                    />
                  }
                >
                  <Plus className="text-muted-foreground size-4" aria-hidden />
                  <span className="text-muted-foreground text-xs">
                    Add position
                  </span>
                </AddPositionPopover>
              </PanelRows>
            ) : null}
          </PanelBody>
        </CollapsibleContent>
      </Collapsible>
    </Panel>
  );
};

const SortableTeamPanel = ({
  isDragging,
  reorderDisabled,
  ...panelProps
}: Parameters<typeof TeamPanel>[0] & {
  isDragging: boolean;
  reorderDisabled: boolean;
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging: isSortableDragging,
    index,
    items,
  } = useSortable({
    id: panelProps.group.teamId,
    disabled: reorderDisabled,
    transition: sortableTransition,
  });
  const motion = sortableMotion({ transform, transition });
  const style: CSSProperties & {
    "--sortable-transform": string;
    "--sortable-transition": string;
  } = {
    "--sortable-transform": motion.transform,
    "--sortable-transition": motion.transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "sortable-plan-item min-w-0",
        (isDragging || isSortableDragging) && "opacity-0"
      )}
    >
      <TeamPanel
        dragHandleAttributes={attributes}
        dragHandleListeners={listeners}
        place={`${index + 1} of ${items.length}`}
        {...panelProps}
      />
    </div>
  );
};

const TeamPanelOverlay = ({ group }: { group: TeamPositionGroup }) => (
  <Panel variant="lifted">
    <PanelHeader>
      <GripVertical className="text-muted-foreground mx-1.5 size-4 shrink-0" />
      <PanelTitle>{group.teamName}</PanelTitle>
    </PanelHeader>
  </Panel>
);

interface TeamRosterProps {
  layout: TeamRosterLayout;
  groups: TeamPositionGroup[];
  isLoading: boolean;
  serviceTypeId: string | null;
  planId: string | null;
  /** Needed to edit people, so only when `personAction` is `edit`. */
  seriesId?: string | null;
  /** The plan's sort instant as an ISO string. */
  dateKey: string | null;
  planTimes?: PlanTime[];
  conflicts?: RosterContext["conflicts"];
  collapsedTeams: Record<string, boolean>;
  onToggleTeam: (teamId: string) => void;
  selected?: SelectedSlot | null;
  personAction: RosterContext["personAction"];
  onSelectPosition: (slot: SlotRef) => void;
  getSlotIntentProps?: GetIntentPrefetchProps<SlotRef>;
  onAddPosition?: AddPosition;
  /** Drag teams into the service type's saved order. Off on phones regardless. */
  reorderable?: boolean;
}

const NO_PLAN_TIMES: PlanTime[] = [];
const NO_CONFLICTS: RosterContext["conflicts"] = new Map();

/** More teams than any screen shows before scrolling. */
const TEAMS_ON_SCREEN = 8;
const TEAMS_ON_PHONE = 4;

/** A plan whose teams have no positions to fill. */
export const NoPositions = ({ children }: { children?: ReactNode }) => (
  <Empty className="min-h-[16rem]">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <CalendarDays />
      </EmptyMedia>
      <EmptyTitle>No positions yet</EmptyTitle>
    </EmptyHeader>
    {children}
  </Empty>
);

/** Brings a team that isn't on the plan onto it, one of its positions at a time. */
export const AddTeamButton = ({
  serviceTypeId,
  groups,
  onAddPosition,
  onSelectPosition,
}: Pick<TeamRosterProps, "serviceTypeId" | "groups" | "onAddPosition"> & {
  onSelectPosition: (slot: SlotRef) => void;
}) =>
  serviceTypeId === null || onAddPosition === undefined ? null : (
    <div>
      <AddPositionPopover
        serviceTypeId={serviceTypeId}
        groups={groups}
        onAddPosition={onAddPosition}
        onSelectPosition={onSelectPosition}
        trigger={
          <Button
            type="button"
            variant={groups.length === 0 ? "default" : "ghost"}
            size="sm"
          />
        }
      >
        <Plus aria-hidden data-icon="inline-start" />
        Add team
      </AddPositionPopover>
    </div>
  );

/** A plan's teams as rosters: each position, then the people on it. */
export const TeamRoster = ({
  layout,
  groups,
  isLoading,
  serviceTypeId,
  planId,
  seriesId = null,
  dateKey,
  planTimes = NO_PLAN_TIMES,
  conflicts = NO_CONFLICTS,
  collapsedTeams,
  onToggleTeam,
  selected = null,
  personAction,
  onSelectPosition,
  getSlotIntentProps,
  onAddPosition,
  reorderable = true,
}: TeamRosterProps) => {
  const isReturn = useIsReturn();
  const [columnOrderByServiceType, updateColumnOrder] = useLineupColumnOrder();
  const [activeTeamId, setActiveTeamId] = useState<string | null>(null);
  const isMobile = useIsMobile();
  const revealClassName = useRevealOnLoad(isLoading);
  const orderedGroups = useMemo(() => {
    if (serviceTypeId === null) {
      return groups;
    }
    return applyLineupColumnOrder(
      groups,
      columnOrderByServiceType[serviceTypeId]
    );
  }, [columnOrderByServiceType, groups, serviceTypeId]);
  const assignments = useMemo(() => collectPlanAssignments(groups), [groups]);
  const activeGroup =
    orderedGroups.find((group) => group.teamId === activeTeamId) ?? null;
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 160, tolerance: 10 },
    })
  );

  const moveTeam = (activeId: string, overId: string | undefined) => {
    if (serviceTypeId === null || overId === undefined || activeId === overId) {
      return;
    }

    const currentOrder = orderedGroups.map((group) => group.teamId);
    const nextOrder = reorderLineupColumnIds(currentOrder, activeId, overId);
    if (
      nextOrder.length === currentOrder.length &&
      nextOrder.every((teamId, index) => teamId === currentOrder[index])
    ) {
      return;
    }

    updateColumnOrder((current) => ({
      ...current,
      [serviceTypeId]: nextOrder,
    }));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTeamId(null);
    moveTeam(
      String(event.active.id),
      event.over === null ? undefined : String(event.over.id)
    );
  };

  if (isLoading) {
    return <TeamRosterSkeleton layout={layout} />;
  }

  const addTeam = (
    <AddTeamButton
      serviceTypeId={serviceTypeId}
      groups={groups}
      onAddPosition={onAddPosition}
      onSelectPosition={onSelectPosition}
    />
  );
  if (groups.length === 0) {
    return <NoPositions>{addTeam}</NoPositions>;
  }

  const context: RosterContext = {
    assignments,
    conflicts,
    serviceTypeId,
    planId,
    seriesId,
    upcomingDateKey: dateKey !== null && isUpcoming(dateKey) ? dateKey : null,
    planTimes,
    selected,
    personAction,
    onSelectPosition,
    getSlotIntentProps,
    onAddPosition,
    groups,
  };

  if (isMobile || !reorderable) {
    return (
      <div className={cn(teamRosterLayoutClassNames[layout], revealClassName)}>
        <ScreenfulFirst
          items={orderedGroups}
          count={isMobile ? TEAMS_ON_PHONE : TEAMS_ON_SCREEN}
          whole={isReturn}
        >
          {(group) => (
            <TeamPanel
              key={group.teamId}
              group={group}
              context={context}
              collapsed={collapsedTeams[group.teamId] ?? false}
              onToggle={onToggleTeam}
            />
          )}
        </ScreenfulFirst>
        {addTeam}
      </div>
    );
  }

  return (
    <div className={cn("relative", revealClassName)}>
      <DndContext
        accessibility={dragHandleAccessibility}
        collisionDetection={closestCenter}
        sensors={sensors}
        onDragStart={(event: DragStartEvent) => {
          setActiveTeamId(String(event.active.id));
        }}
        onDragCancel={() => {
          setActiveTeamId(null);
        }}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={orderedGroups.map((group) => group.teamId)}
          strategy={
            layout === "row"
              ? horizontalListSortingStrategy
              : verticalListSortingStrategy
          }
        >
          <div className={teamRosterLayoutClassNames[layout]}>
            <ScreenfulFirst
              items={orderedGroups}
              count={TEAMS_ON_SCREEN}
              whole={isReturn}
            >
              {(group, index) => (
                <SortableTeamPanel
                  key={group.teamId}
                  group={group}
                  context={context}
                  collapsed={collapsedTeams[group.teamId] ?? false}
                  onToggle={onToggleTeam}
                  isDragging={activeTeamId === group.teamId}
                  reorderDisabled={serviceTypeId === null}
                  onMove={(offset) => {
                    moveTeam(
                      group.teamId,
                      orderedGroups[index + offset]?.teamId
                    );
                  }}
                />
              )}
            </ScreenfulFirst>
            {addTeam}
          </div>
        </SortableContext>
        <DragOverlay zIndex={60} dropAnimation={sortableDropAnimation}>
          {activeGroup ? <TeamPanelOverlay group={activeGroup} /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
};
