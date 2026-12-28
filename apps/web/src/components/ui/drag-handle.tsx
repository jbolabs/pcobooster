import { GripVertical } from "@pcobooster/ui/icons";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type * as React from "react";

const dragHandleVariants = cva(
  "text-muted-foreground/55 hover:text-foreground focus-visible:ring-ring/50 inline-flex shrink-0 cursor-grab touch-manipulation items-center justify-center self-stretch rounded-lg border-0 bg-transparent outline-none focus-visible:ring-3 active:cursor-grabbing disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      size: {
        default: "w-9 pointer-coarse:w-11",
        sm: "w-8 pointer-coarse:w-10",
      },
      place: {
        beside: "",
        // With a mouse, it takes the place of the icon that starts a `group/sortable` row.
        "over-icon":
          "can-hover:absolute can-hover:z-10 can-hover:inset-y-1.5 can-hover:left-1 can-hover:opacity-0 can-hover:group-hover/sortable:opacity-100 can-hover:focus-visible:opacity-100",
      },
    },
    defaultVariants: {
      size: "default",
      place: "beside",
    },
  }
);

const offsetOf = (key: string): -1 | 1 | null => {
  switch (key) {
    case "ArrowUp":
    case "ArrowLeft": {
      return -1;
    }
    case "ArrowDown":
    case "ArrowRight": {
      return 1;
    }
    default: {
      return null;
    }
  }
};

/**
 * Grip for dnd-kit sortables; spread the sortable attributes and listeners onto it. Arrow keys
 * call `onMove`. Put the place in its label ("3 of 11"): it is read again after each move.
 */
const DragHandle = ({
  className,
  size,
  place,
  onMove,
  ...props
}: Omit<React.ComponentProps<"button">, "onKeyDown"> &
  VariantProps<typeof dragHandleVariants> & {
    onMove?: (offset: -1 | 1) => void;
  }) => (
  <button
    data-slot="drag-handle"
    type="button"
    onKeyDown={(event) => {
      const offset = offsetOf(event.key);
      if (
        offset === null ||
        onMove === undefined ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return;
      }
      event.preventDefault();
      const grip = event.currentTarget;
      onMove(offset);
      // Moving the row in the page drops its focus.
      requestAnimationFrame(() => {
        grip.scrollIntoView({ block: "nearest", inline: "nearest" });
        grip.focus({ preventScroll: true });
      });
    }}
    className={cn(dragHandleVariants({ size, place }), className)}
    {...props}
  >
    <GripVertical className="size-4" aria-hidden />
  </button>
);

export { DragHandle };
