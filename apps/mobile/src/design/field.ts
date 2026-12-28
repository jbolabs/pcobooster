import { colors } from "./colors";
import { Metrics, Radius, Spacing } from "./metrics";
import { fontSize } from "./typography";

/**
 * A text field with its own surface, the same on every page and sheet. Give it the fill that
 * stands out from what it sits on: `surfaceCard` on the canvas, `surfaceSecondary` on a sheet,
 * `surfaceMuted` inside a card.
 */
export const fieldStyle = {
  borderCurve: "continuous",
  borderRadius: Radius.control,
  color: colors.ink,
  fontSize: fontSize("body"),
  minHeight: Metrics.minimumTapTarget,
  paddingHorizontal: Spacing.lg,
  paddingVertical: Spacing.md,
} as const;
