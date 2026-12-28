import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent } from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  useSortable,
} from "@dnd-kit/sortable";
import { sectionChoices } from "@pcobooster/planning-center-models/section-order";
import { Plus, X } from "@pcobooster/ui/icons";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { SectionPlace } from "@/lib/section-places";
import { sectionPlace } from "@/lib/section-places";
import { sortableMotion, sortableTransition } from "@/lib/sortable-motion";
import { cn } from "@/lib/utils";

/** A section in the order: drag it, or press it to take it out. */
const PlaceChip = ({
  place,
  position,
  total,
  onRemove,
  onMove,
}: {
  place: SectionPlace;
  position: number;
  total: number;
  onRemove: () => void;
  onMove: (offset: -1 | 1) => void;
}) => {
  const { listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: place.id, transition: sortableTransition });
  const motion = sortableMotion({ transform, transition });
  const style: CSSProperties & {
    "--sortable-transform": string;
    "--sortable-transition": string;
  } = {
    "--sortable-transform": motion.transform,
    "--sortable-transition": motion.transition,
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      onMove(event.key === "ArrowLeft" ? -1 : 1);
    }
  };
  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn("sortable-plan-item", isDragging && "relative z-10")}
      {...listeners}
    >
      <Button
        type="button"
        variant="secondary"
        size="xs"
        aria-label={`Remove ${place.label}, ${position} of ${total}`}
        aria-keyshortcuts="ArrowLeft ArrowRight"
        onKeyDown={handleKeyDown}
        onClick={(event) => {
          // The keyboard stays in the order when the chip it was on goes.
          const chip = event.currentTarget.closest("li");
          const next = chip?.nextElementSibling ?? chip?.previousElementSibling;
          next?.querySelector("button")?.focus();
          onRemove();
        }}
      >
        {place.label}
        <X data-icon="inline-end" className="text-muted-foreground" />
      </Button>
    </li>
  );
};

/** Puts a song's sections in order: drag to move, press to take out or add. */
export const SectionOrderEditor = ({
  title,
  draft,
  setDraft,
  usual,
  chart,
  children,
}: {
  /** Which plans the order is for; a phone's sheet shows its own title. */
  title: string;
  draft: readonly SectionPlace[];
  setDraft: (draft: readonly SectionPlace[]) => void;
  /** The arrangement's own order, whose sections are offered first. */
  usual: readonly string[];
  /** The Lyrics & Chords text, whose headings are offered too. */
  chart: string;
  children?: ReactNode;
}) => {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 160, tolerance: 10 },
    })
  );
  const move = (from: number, to: number) => {
    if (to >= 0 && to < draft.length) {
      setDraft(arrayMove([...draft], from, to));
    }
  };
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (over !== null) {
      move(
        draft.findIndex(({ id }) => id === active.id),
        draft.findIndex(({ id }) => id === over.id)
      );
    }
  };

  return (
    <div className="flex flex-col gap-3 p-2 max-md:px-3 max-md:pb-4">
      <p aria-hidden className="px-1 pt-1 text-sm font-medium max-md:hidden">
        {title}
      </p>
      <DndContext
        collisionDetection={closestCenter}
        sensors={sensors}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={draft.map(({ id }) => id)}
          strategy={rectSortingStrategy}
        >
          {draft.length === 0 ? null : (
            <ol
              aria-label="Order"
              data-base-ui-swipe-ignore
              className="flex flex-wrap gap-1"
            >
              {draft.map((place, index) => (
                <PlaceChip
                  key={place.id}
                  place={place}
                  position={index + 1}
                  total={draft.length}
                  onRemove={() => {
                    setDraft(draft.filter((other) => other.id !== place.id));
                  }}
                  onMove={(offset) => {
                    move(index, index + offset);
                  }}
                />
              ))}
            </ol>
          )}
        </SortableContext>
      </DndContext>
      <ul
        aria-label="Add a section"
        className="border-hairline flex flex-wrap gap-1 border-t pt-3"
      >
        {sectionChoices(usual, chart).map((label) => (
          <li key={label}>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-label={`Add ${label}`}
              onClick={() => {
                setDraft([...draft, sectionPlace(label)]);
              }}
            >
              <Plus data-icon="inline-start" />
              {label}
            </Button>
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
};
