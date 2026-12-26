import { cn } from "cn";
import type * as React from "react";

/** Controls that float over what they act on, such as the plan’s add buttons and a PDF’s pages. */
export const FloatingBar = ({
  className,
  ...props
}: React.ComponentProps<"div">) => (
  <div
    data-slot="floating-bar"
    className={cn(
      "bg-popover text-popover-foreground ring-foreground/5 dark:ring-foreground/10 pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-lg ring-1 @max-[17rem]:gap-0",
      className
    )}
    {...props}
  />
);
