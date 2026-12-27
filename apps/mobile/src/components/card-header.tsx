import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { AppText } from "../design/app-text";
import { colors, tokenColor } from "../design/colors";
import { Metrics, Spacing } from "../design/metrics";
import { useAccessibilityTextSize } from "../design/text-size";

/** How much of the muted surface tints a card's top row. */
export const CARD_HEADER_TINT = 0.4;

/** The same row in a list that draws no edge around its card, so the tint alone sets it apart. */
export const LIST_HEADER_TINT = 0.7;

const styles = StyleSheet.create({
  header: {
    alignItems: "center",
    backgroundColor: tokenColor("surfaceMuted", CARD_HEADER_TINT),
    borderBottomColor: colors.hairlineSubtle,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  text: {
    alignItems: "baseline",
    columnGap: Spacing.sm + 2,
    flexDirection: "row",
    flexWrap: "wrap",
  },
  textBeside: { flex: 1 },
  /** At large text a control that no longer fits goes under the title, not beside its broken words. */
  textWrapping: { flexBasis: "auto", flexGrow: 1, flexShrink: 1 },
  wrapping: { flexWrap: "wrap" },
});

interface CardHeaderProps {
  readonly title: string;
  /** The card's one-line state: a count, a total, a date. */
  readonly summary?: string | null;
  /** A trailing control. */
  readonly accessory?: ReactNode;
}

/**
 * A card's tinted top row (the web's `PanelHeading`): what the card is, its state in muted text
 * beside it, and a trailing control. Goes first in a `SurfaceCard` with no padding.
 */
export const CardHeader = ({
  title,
  summary = null,
  accessory,
}: CardHeaderProps) => {
  const wraps = useAccessibilityTextSize();
  return (
    <View style={[styles.header, wraps ? styles.wrapping : null]}>
      <View
        accessibilityLabel={summary === null ? title : `${title}, ${summary}`}
        accessibilityRole="header"
        accessible
        style={[styles.text, wraps ? styles.textWrapping : styles.textBeside]}
      >
        <AppText font="subheadline" weight="semibold">
          {title}
        </AppText>
        {summary === null ? null : (
          <AppText color={colors.inkSecondary} font="subheadline" tabular>
            {summary}
          </AppText>
        )}
      </View>
      {accessory}
    </View>
  );
};
