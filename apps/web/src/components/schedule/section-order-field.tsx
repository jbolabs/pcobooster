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
import { sectionCode } from "@pcobooster/planning-center-models/chord-chart-lines";
import { playedSequence } from "@pcobooster/planning-center-models/practice";
import {
  isSameSectionOrder,
  sectionChoices,
} from "@pcobooster/planning-center-models/section-order";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { ChevronsUpDown, Plus, X } from "lucide-react";
import type { CSSProperties, KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { useArrangementChart } from "@/hooks/use-arrangement-chart";
import { useDraftPopover } from "@/hooks/use-persist-on-close-popover";
import { sortableMotion, sortableTransition } from "@/lib/sortable-motion";
import { cn } from "@/lib/utils";

/** One place in the order. Sections repeat, so each place has its own id. */
interface Place {
  readonly id: string;
  readonly label: string;
}

const placeOf = (label: string): Place => ({ id: crypto.randomUUID(), label });

const labelsOf = (places: readonly Place[]) => places.map(({ label }) => label);

/** A section in the order: drag it, or press it to take it out. */
const PlaceChip = ({
  place,
  position,
  total,
  onRemove,
  onMove,
}: {
  place: Place;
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

/**
 * The order the song's sections are played in on this plan, saved as its window closes. The
 * arrangement, and every other plan with it, keeps its own.
 */
export const SectionOrderField = ({
  item,
  onSave,
}: {
  item: PlanItem;
  onSave: (order: readonly string[]) => void;
}) => {
  const played = playedSequence(item);
  const usual = item.arrangement?.sequence ?? [];
  const chart = useArrangementChart(item).arrangement?.chordChart ?? "";
  const { draft, setDraft, open, handleOpenChange, contentRef } =
    useDraftPopover<readonly Place[]>({
      value: played.map(placeOf),
      equals: (chosen) =>
        // Planning Center can't take an empty order.
        chosen.length === 0 || isSameSectionOrder(labelsOf(chosen), played),
      onPersist: (chosen) => {
        onSave(labelsOf(chosen));
      },
    });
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
    <Field>
      <FieldLabel htmlFor={`pane-order-${item.id}`}>Order</FieldLabel>
      <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
        <ResponsivePopoverTrigger
          render={
            <Button
              id={`pane-order-${item.id}`}
              type="button"
              variant="input"
              className="w-full justify-between"
              aria-label={`Order: ${played.length === 0 ? "none" : played.join(", ")}`}
            />
          }
        >
          <span className="min-w-0 truncate">
            {played.length === 0 ? "None" : played.map(sectionCode).join("  ")}
          </span>
          <ChevronsUpDown className="text-muted-foreground" aria-hidden />
        </ResponsivePopoverTrigger>
        <ResponsivePopoverContent
          ref={contentRef}
          title="Order on this plan"
          showTitle
          align="start"
          className="w-80"
        >
          <div className="flex flex-col gap-3 p-2 max-md:px-3 max-md:pb-4">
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
                          setDraft(
                            draft.filter((other) => other.id !== place.id)
                          );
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
              className="border-border/60 flex flex-wrap gap-1 border-t pt-3"
            >
              {sectionChoices(usual, chart).map((label) => (
                <li key={label}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    aria-label={`Add ${label}`}
                    onClick={() => {
                      setDraft([...draft, placeOf(label)]);
                    }}
                  >
                    <Plus data-icon="inline-start" />
                    {label}
                  </Button>
                </li>
              ))}
            </ul>
            {usual.length === 0 ||
            isSameSectionOrder(labelsOf(draft), usual) ? null : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="self-start"
                onClick={() => {
                  setDraft(usual.map(placeOf));
                }}
              >
                Usual order
              </Button>
            )}
          </div>
        </ResponsivePopoverContent>
      </ResponsivePopover>
    </Field>
  );
};
