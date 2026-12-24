import {
  TIREDNESS_LABELS,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import type { TirednessLevel } from "@pcobooster/planning-center-models/tiredness";

import { cn } from "@/lib/utils";

const tirednessText: Record<TirednessLevel, string> = {
  rested: "text-foreground",
  busy: "text-status-scheduled",
  tired: "text-status-declined",
};

/** How tired someone is, 0 to 100, and the word for it. */
export const TirednessScore = ({
  tiredness,
  variant = "labeled",
}: {
  tiredness: number;
  /** `number` leaves out the word where space is tight. */
  variant?: "labeled" | "number";
}) => {
  const level = tirednessLevel(tiredness);
  return (
    <span className="flex shrink-0 items-baseline gap-1">
      <span
        className={cn(
          "text-base leading-none font-semibold tabular-nums",
          tirednessText[level]
        )}
      >
        {tiredness}
      </span>
      <span
        className={
          variant === "number" ? "sr-only" : "text-muted-foreground text-xs"
        }
      >
        {TIREDNESS_LABELS[level]}
      </span>
    </span>
  );
};
