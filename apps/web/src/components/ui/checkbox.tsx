import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";

const Checkbox = ({ className, ...props }: CheckboxPrimitive.Root.Props) => (
  <CheckboxPrimitive.Root
    data-slot="checkbox"
    className={cn(
      "peer focus-visible:border-ring focus-visible:ring-ring/30 data-checked:bg-primary data-checked:text-primary-foreground data-unchecked:inset-ring-muted-foreground relative flex size-4 shrink-0 items-center justify-center rounded-[5px] outline-none after:absolute after:-inset-2 focus-visible:ring-3 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-unchecked:inset-ring",
      className
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator
      data-slot="checkbox-indicator"
      className="flex items-center justify-center"
    >
      <HugeiconsIcon icon={Tick02Icon} strokeWidth={3} className="size-3" />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
);

export { Checkbox };
