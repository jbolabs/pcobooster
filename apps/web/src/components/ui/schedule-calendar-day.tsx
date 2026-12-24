import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type * as React from "react";

const scheduleCalendarDayVariants = cva(
  "focus-visible:ring-ring/50 flex aspect-square w-full touch-manipulation items-center justify-center rounded-xl text-sm tabular-nums outline-none select-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-35",
  {
    variants: {
      tone: {
        open: "hover:bg-muted active:bg-muted text-foreground",
        confirmed:
          "bg-status-confirmed/15 text-status-confirmed hover:bg-status-confirmed/25 active:bg-status-confirmed/25 font-semibold",
        pending:
          "bg-status-scheduled/15 text-status-scheduled hover:bg-status-scheduled/25 active:bg-status-scheduled/25 font-semibold",
        selected: "bg-foreground text-background",
      },
      /** Blocked days read as crossed out, whatever else is on them. */
      blocked: {
        true: "text-muted-foreground line-through decoration-[1.5px]",
        false: "",
      },
      marked: {
        true: "ring-foreground/60 ring-2",
        false: "",
      },
    },
    compoundVariants: [{ tone: "open", blocked: true, className: "bg-muted" }],
    defaultVariants: { tone: "open", blocked: false, marked: false },
  }
);

type ScheduleCalendarDayTone = NonNullable<
  VariantProps<typeof scheduleCalendarDayVariants>["tone"]
>;

/** A day in a person's own month, tinted by what they are on. */
const ScheduleCalendarDay = ({
  className,
  tone,
  blocked,
  marked,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof scheduleCalendarDayVariants>) => (
  <button
    data-slot="schedule-calendar-day"
    type="button"
    className={cn(
      scheduleCalendarDayVariants({ tone, blocked, marked }),
      className
    )}
    {...props}
  />
);

export { ScheduleCalendarDay };
export type { ScheduleCalendarDayTone };
