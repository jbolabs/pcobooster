/** What every plan tab's More menu ends with. */
export const planMenuItems = ({
  onOpenBrief,
  onOpenPlanningCenter,
}: {
  onOpenBrief?: () => void;
  onOpenPlanningCenter?: () => void;
}) =>
  [
    { label: "Brief", onPress: onOpenBrief },
    { label: "Open in Planning Center", onPress: onOpenPlanningCenter },
  ].flatMap(({ label, onPress }) =>
    onPress === undefined ? [] : [{ type: "action" as const, label, onPress }]
  );
