import {
  closestCenter,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type {
  CollisionDetection,
  DragEndEvent,
  DragStartEvent,
} from "@dnd-kit/core";
import {
  movePlanRows,
  rowsUnder,
  sectionDropTargets,
} from "@pcobooster/planning-center-models/plan-sections";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useState } from "react";

interface UsePlanBuilderDragOptions {
  items: PlanItem[];
  /** The rows selected with another, which move with it; none for any other row. */
  selectedWith: (itemId: string) => readonly string[];
  onReorder: (
    nextItems: PlanItem[],
    movedItemId: string,
    movedWith: readonly string[]
  ) => void;
}

/** Drag to reorder the run sheet's rows. A header takes the rows under it along, and a selected row the others. */
export const usePlanBuilderDrag = ({
  items,
  selectedWith,
  onReorder,
}: UsePlanBuilderDragOptions) => {
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 160, tolerance: 10 },
    })
  );

  const chosen = activeItemId === null ? [] : selectedWith(activeItemId);
  const section =
    activeItemId === null || chosen.length > 0
      ? []
      : rowsUnder(items, activeItemId);
  const movedWith = [...chosen, ...section];
  const dropTargets =
    activeItemId === null || section.length === 0
      ? null
      : sectionDropTargets(items, activeItemId);
  const collisionDetection: CollisionDetection = (args) =>
    closestCenter(
      dropTargets === null
        ? args
        : {
            ...args,
            droppableContainers: args.droppableContainers.filter(({ id }) =>
              dropTargets.has(String(id))
            ),
          }
    );

  const onDragStart = (event: DragStartEvent) => {
    setActiveItemId(String(event.active.id));
  };

  const onDragEnd = (event: DragEndEvent) => {
    setActiveItemId(null);
    const overId = event.over ? String(event.over.id) : null;
    const movedId = String(event.active.id);
    if (overId === null) {
      return;
    }
    const nextItems = movePlanRows(items, movedId, movedWith, overId);
    if (nextItems !== items) {
      onReorder(nextItems, movedId, movedWith);
    }
  };

  return {
    sensors,
    collisionDetection,
    activeItemId,
    /** The rows going along with the one being dragged, hidden until it lands. */
    rowsAlong: new Set(movedWith),
    dragHandlers: {
      onDragStart,
      onDragEnd,
      onDragCancel: () => {
        setActiveItemId(null);
      },
    },
  };
};
