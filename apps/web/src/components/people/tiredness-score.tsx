import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import {
  describeTiredness,
  measureTiredness,
  TIREDNESS_LABELS,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import type { TirednessLevel } from "@pcobooster/planning-center-models/tiredness";

import { HoverLabel } from "@/components/ui/hover-card";
import { Meter } from "@/components/ui/metric";
import type { MeterTone } from "@/components/ui/metric";
import { cn } from "@/lib/utils";

type TirednessDays = PeopleDashboardPerson["tirednessDays"];

const levelText: Record<TirednessLevel, string> = {
  rested: "text-foreground",
  busy: "text-status-scheduled",
  tired: "text-status-declined",
};

const levelTone: Record<TirednessLevel, MeterTone> = {
  rested: "positive",
  busy: "attention",
  tired: "negative",
};

/** How tired someone is today, 0 to 100, with the days behind it on hover. */
export const TirednessScore = ({
  days,
  meter = false,
}: {
  days: TirednessDays;
  /** Draws the score as a bar under it. */
  meter?: boolean;
}) => {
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
      trigger={<span className="flex flex-col gap-1" />}
    >
      <span className="tabular-nums">
        <span className={cn("font-medium", levelText[level])}>{score}</span>{" "}
        <span className="text-muted-foreground text-xs">
          {TIREDNESS_LABELS[level]}
        </span>
      </span>
      {meter ? <Meter value={score / 100} tone={levelTone[level]} /> : null}
    </HoverLabel>
  );
};
