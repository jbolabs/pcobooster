import { Check } from "lucide-react";
import type { ComponentProps } from "react";

import { CommandItem } from "@/components/ui/command";
import {
  getSelectionPickerOptionClassName,
  getSelectionPickerShellClassName,
} from "@/components/ui/selection-picker-styles";
import { cn } from "@/lib/utils";

export const SelectionPickerShell = ({
  className,
  layout = "list",
  ...props
}: ComponentProps<"div"> & { layout?: "list" | "segment" }) => (
  <div
    className={cn(getSelectionPickerShellClassName(layout), className)}
    {...props}
  />
);

export const SelectionPickerOption = ({
  selected,
  layout = "row",
  disabled = false,
  className,
  ...props
}: Omit<ComponentProps<"button">, "type"> & {
  selected: boolean;
  layout?: "segment" | "row";
  disabled?: boolean;
}) => (
  <button
    type="button"
    aria-pressed={selected}
    disabled={disabled}
    className={cn(
      getSelectionPickerOptionClassName({ selected, layout, disabled }),
      className
    )}
    {...props}
  />
);

/** Centered on the first line of the row's text, whether the row aligns to the top or center. */
export const SelectionPickerCheckbox = ({
  selected,
}: {
  selected: boolean;
}) => (
  <span aria-hidden className="flex h-lh shrink-0 items-center">
    <span
      className={cn(
        "border-border flex size-4 items-center justify-center rounded-sm border",
        selected
          ? "border-foreground bg-foreground text-background"
          : "bg-background"
      )}
    >
      {selected ? <Check className="size-2.5" /> : null}
    </span>
  </span>
);

/** A checkable row in a searchable list. The checkbox stands in for the item's own tick. */
export const SelectionPickerCommandItem = ({
  selected,
  ...props
}: ComponentProps<typeof CommandItem> & { selected: boolean }) => (
  <CommandItem
    aria-checked={selected}
    className="gap-3 [&>svg:last-child]:hidden"
    {...props}
  />
);
