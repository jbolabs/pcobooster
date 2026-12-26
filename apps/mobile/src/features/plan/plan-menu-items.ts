import type { PlanSegment } from "./reads";

/** What every plan tab's More menu ends with. */
export const planMenuItems = ({
  segment,
  onCollapse,
  onExpand,
  onEarlierTeam,
  onEditTitles,
  onOpenBrief,
  onOpenPlanningCenter,
}: {
  /** The open tab; beside the order, the one next to it. */
  segment: PlanSegment;
  onCollapse: () => void;
  onExpand: () => void;
  onEarlierTeam?: () => void;
  onEditTitles?: () => void;
  onOpenBrief?: () => void;
  onOpenPlanningCenter?: () => void;
}) =>
  [
    ...(segment === "Lineup"
      ? [
          { label: "Use an earlier team", onPress: onEarlierTeam },
          { label: "Collapse all teams", onPress: onCollapse },
          { label: "Expand all teams", onPress: onExpand },
        ]
      : []),
    { label: "Edit title", onPress: onEditTitles },
    { label: "Brief", onPress: onOpenBrief },
    { label: "Open in Planning Center", onPress: onOpenPlanningCenter },
  ].flatMap(({ label, onPress }) =>
    onPress === undefined ? [] : [{ type: "action" as const, label, onPress }]
  );
