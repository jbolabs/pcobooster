import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";
import { missingSectionsNote } from "@pcobooster/planning-center-models/chord-chart-lines";
import { playedSequence } from "@pcobooster/planning-center-models/practice";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { useArrangementChart } from "@/hooks/use-arrangement-chart";
import { cn } from "@/lib/utils";

/** Sections this plan plays that the song's chart never writes out, when there are any. */
export const MissingSections = ({
  item,
  arrangement,
  className,
}: {
  item: PlanItem;
  arrangement: ChordChartArrangement | null;
  className?: string;
}) => {
  const note =
    arrangement === null
      ? null
      : missingSectionsNote(arrangement.chordChart, playedSequence(item));
  return note === null ? null : (
    <p className={cn("text-muted-foreground text-xs", className)}>{note}</p>
  );
};

/** The same, for a screen that hasn't read the song's chart itself. */
export const ItemMissingSections = ({
  item,
  className,
}: {
  item: PlanItem;
  className?: string;
}) => {
  const { arrangement } = useArrangementChart(item);
  return (
    <MissingSections
      item={item}
      arrangement={arrangement}
      className={className}
    />
  );
};
