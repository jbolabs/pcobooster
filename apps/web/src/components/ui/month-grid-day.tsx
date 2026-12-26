import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type * as React from "react";

const monthGridDayVariants = cva(
  "hover:bg-muted/60 focus-visible:ring-ring/50 data-[selected=true]:ring-ring/40 flex aspect-square w-full flex-col items-start justify-between text-left text-xs tabular-nums outline-none focus-visible:ring-2 data-[selected=true]:ring-2",
  {
    variants: {
      size: {
        sm: "max-h-12 min-h-7 items-center justify-center rounded-xl text-sm",
        default: "rounded-xl p-1.5",
        lg: "min-h-10 rounded-xl p-1 sm:min-h-16 sm:p-2",
      },
      tone: {
        empty: "text-foreground",
        light: "bg-muted/60 text-foreground",
        busy: "bg-status-confirmed-bright/15 text-foreground",
        peak: "bg-status-confirmed-bright/30 text-foreground",
        confirmed: "bg-status-confirmed/15 text-foreground font-semibold",
        scheduled: "bg-status-scheduled/15 text-foreground font-semibold",
        rehearsal: "bg-muted text-foreground font-semibold",
      },
      /** Diagonal stripes over the tone: they can't serve that day. */
      blocked: {
        true: "blocked-stripes",
        false: "",
      },
    },
    defaultVariants: {
      size: "default",
      tone: "empty",
      blocked: false,
    },
  }
);

type MonthGridDayTone = NonNullable<
  VariantProps<typeof monthGridDayVariants>["tone"]
>;

/** A tappable day in a month grid, tinted by how busy or committed the day is. */
const MonthGridDay = ({
  className,
  size,
  tone,
  blocked,
  selected = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof monthGridDayVariants> & { selected?: boolean }) => (
  <button
    data-slot="month-grid-day"
    data-selected={selected}
    data-tone={tone}
    type="button"
    className={cn(monthGridDayVariants({ size, tone, blocked }), className)}
    {...props}
  />
);

export { MonthGridDay };
export type { MonthGridDayTone };
