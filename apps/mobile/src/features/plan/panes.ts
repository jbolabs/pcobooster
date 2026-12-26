import { segments } from "./reads";
import type { PlanSegment } from "./reads";

export interface PlanPanes {
  /** Whether the order shows. */
  readonly order: boolean;
  /** The tab showing apart from the order, if any. */
  readonly tab: Exclude<PlanSegment, "Plan"> | null;
  /** What the tab picker offers. */
  readonly choices: readonly PlanSegment[];
}

/**
 * What a plan shows for its open tab. With room for two panes the order stays on the left and
 * the picker switches the rest, starting on Teams.
 */
export const planPanes = (segment: PlanSegment, beside: boolean): PlanPanes => {
  if (beside) {
    return {
      order: true,
      tab: segment === "Plan" ? "Lineup" : segment,
      choices: segments.filter((name) => name !== "Plan"),
    };
  }
  return segment === "Plan"
    ? { order: true, tab: null, choices: segments }
    : { order: false, tab: segment, choices: segments };
};
