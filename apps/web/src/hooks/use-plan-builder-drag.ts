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
import { reorderPlanItems } from "@pcobooster/planning-center-models/plan-item-order";
import {
  movePlanSection,
  rowsUnder,
  sectionDropTargets,
} from "@pcobooster/planning-center-models/plan-sections";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useState } from "react";

interface UsePlanBuilderDragOptions {
  items: PlanItem[];
  onReorder: (
    nextItems: PlanItem[],
    movedItemId: string,
    movedWith: readonly string[]
  ) => void;
}

/** Drag to reorder the run sheet's rows. A header takes the rows under it along. */
export const usePlanBuilderDrag = ({
  items,
  onReorder,
}: UsePlanBuilderDragOptions) => {
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 160, tolerance: 10 },
    })
  );

  const movedWith = activeItemId === null ? [] : rowsUnder(items, activeItemId);
  const dropTargets =
    activeItemId === null || movedWith.length === 0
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
    const nextItems =
      movedWith.length === 0
        ? reorderPlanItems(items, movedId, overId)
        : movePlanSection(items, movedId, overId);
    if (nextItems !== items) {
      onReorder(nextItems, movedId, movedWith);
    }
  };

  return {
    sensors,
    collisionDetection,
    activeItemId,
    /** The rows going along with the header being dragged, hidden until it lands. */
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
