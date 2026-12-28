import { ChevronDown } from "@pcobooster/ui/icons";
import { useId } from "react";

import { Item } from "@/components/ui/item";
import { cn } from "@/lib/utils";

/** Opens the spots recent plans left open too, listed under it so nothing above moves. */
export const UsuallyOpenToggle = ({
  count,
  open,
  size = "row",
  onToggle,
}: {
  count: number;
  open: boolean;
  size?: "row" | "flush";
  onToggle: () => void;
}) => {
  const labelId = useId();
  return (
    <Item
      size={size}
      className="min-h-9"
      render={
        <button type="button" aria-expanded={open} aria-labelledby={labelId} />
      }
      onClick={onToggle}
    >
      <span
        id={labelId}
        className="text-muted-foreground min-w-0 flex-1 text-xs tabular-nums"
      >
        {count} usually left open
      </span>
      <ChevronDown
        aria-hidden
        className={cn(
          "text-muted-foreground size-3.5 shrink-0 opacity-60",
          !open && "-rotate-90"
        )}
      />
    </Item>
  );
};
