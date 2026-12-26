import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import {
  describeTiredness,
  measureTiredness,
  TIREDNESS_LABELS,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import type { TirednessLevel } from "@pcobooster/planning-center-models/tiredness";

import { HoverLabel } from "@/components/ui/hover-card";
import { cn } from "@/lib/utils";

type TirednessDays = PeopleDashboardPerson["tirednessDays"];

const levelText: Record<TirednessLevel, string> = {
  rested: "text-foreground",
  busy: "text-status-scheduled",
  tired: "text-status-declined",
};

/** How tired someone is today, 0 to 100, with the days behind it on hover. */
export const TirednessScore = ({ days }: { days: TirednessDays }) => {
  const score = measureTiredness(days);
  const level = tirednessLevel(score);
  return (
    <HoverLabel
      label={
        <span className="flex flex-col gap-0.5">
          {describeTiredness(days, "On a plan today").map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      }
      trigger={<span />}
    >
      <span className="tabular-nums">
        <span className={cn("font-medium", levelText[level])}>{score}</span>{" "}
        <span className="text-muted-foreground text-xs">
          {TIREDNESS_LABELS[level]}
        </span>
      </span>
    </HoverLabel>
  );
};
