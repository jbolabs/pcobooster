import type { ReactNode } from "react";

import type { ScheduleStatusDotStatus } from "@/components/schedule/status-dot";
import { cn } from "@/lib/utils";

const statusDotClassName: Record<ScheduleStatusDotStatus, string> = {
  confirmed: "bg-status-confirmed-bright",
  scheduled: "bg-status-scheduled-bright",
  declined: "bg-status-declined-bright",
};

/**
 * Marks an avatar with a person's schedule: a corner dot for this assignment's status,
 * and a blue ring when they also serve elsewhere on the plan. The two combine.
 */
export const AvatarStatus = ({
  status,
  alsoScheduled = false,
  size = "default",
  children,
}: {
  status?: ScheduleStatusDotStatus | null;
  /** Scheduled for another position on the same plan. */
  alsoScheduled?: boolean;
  /** Matches the avatar inside. */
  size?: "default" | "sm";
  children: ReactNode;
}) => (
  <span
    className={cn(
      // `isolate` keeps the dot's z-index inside the avatar, so sticky headers cover it.
      "relative isolate inline-flex shrink-0 rounded-full",
      alsoScheduled && "ring-status-info ring-offset-card ring-2 ring-offset-2"
    )}
  >
    {children}
    {status === null || status === undefined ? null : (
      <span
        aria-hidden
        className={cn(
          "ring-card absolute z-10 rounded-full ring-2",
          size === "sm"
            ? "-right-0.5 -bottom-0.5 size-2"
            : "right-0 bottom-0 size-2.5",
          statusDotClassName[status]
        )}
      />
    )}
  </span>
);
