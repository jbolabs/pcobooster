import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";

import { AppText } from "../design/app-text";
import { colors } from "../design/colors";
import { Spacing } from "../design/metrics";
import { Glyph } from "./glyph";

/** Cells wrap to a new row below these widths, which grow with the text size. */
const CELL_MIN_WIDTH = { regular: 132, compact: 104 } as const;

const CHEVRON_SIZE = 13;

const styles = StyleSheet.create({
  cell: {
    borderColor: colors.hairlineSubtle,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexBasis: "22%",
    flexGrow: 1,
    gap: Spacing.xxs,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  // The card clips the outer cells' lines, so only the lines between cells show.
  cells: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginLeft: -StyleSheet.hairlineWidth,
    marginTop: -StyleSheet.hairlineWidth,
  },
  pressed: { backgroundColor: colors.surfaceHighlight },
  value: { alignItems: "center", flexDirection: "row", gap: Spacing.xs },
  valueText: { flexShrink: 1 },
});

/** Cells side by side in a card, divided by hairlines (the web's `PanelCells`). */
export const CardCells = ({
  children,
  testID,
}: {
  children: ReactNode;
  testID?: string;
}) => (
  <View style={styles.cells} testID={testID}>
    {children}
  </View>
);

interface CardCellProps {
  readonly label: string;
  readonly value: string;
  readonly caption?: string | null;
  /** `compact` fits three short figures across a phone. */
  readonly width?: keyof typeof CELL_MIN_WIDTH;
  /** Replaces the value when it reads badly aloud. */
  readonly spokenValue?: string;
  /** Opens or closes what stands behind the figure; `expanded` says which. */
  readonly onPress?: () => void;
  readonly expanded?: boolean;
  readonly testID?: string;
}

/** One figure: its label, the value, and an optional caption. */
export const CardCell = ({
  label,
  value,
  caption = null,
  spokenValue = value,
  width = "regular",
  onPress,
  expanded = false,
  testID,
}: CardCellProps) => {
  const { fontScale, width: windowWidth } = useWindowDimensions();
  const spoken = [label, spokenValue, caption]
    .filter((part) => part !== null)
    .join(", ");
  const cellStyle = [
    styles.cell,
    {
      // Never wider than a card, which would cut the label off.
      minWidth: Math.min(
        CELL_MIN_WIDTH[width] * Math.max(1, fontScale),
        windowWidth - 2 * Spacing.lg
      ),
    },
  ];
  const body = (
    <>
      <AppText color={colors.inkSecondary} font="meta">
        {label}
      </AppText>
      <View style={styles.value}>
        <AppText
          font="title3"
          style={styles.valueText}
          tabular
          weight="semibold"
        >
          {value}
        </AppText>
        {onPress === undefined ? null : (
          <Glyph
            color={colors.inkTertiary}
            size={CHEVRON_SIZE * Math.max(1, fontScale)}
            symbol={expanded ? "chevronUp" : "chevronDown"}
            weight="semibold"
          />
        )}
      </View>
      {caption === null ? null : (
        <AppText color={colors.inkSecondary} font="meta" numberOfLines={2}>
          {caption}
        </AppText>
      )}
    </>
  );
  return onPress === undefined ? (
    <View accessibilityLabel={spoken} accessible style={cellStyle}>
      {body}
    </View>
  ) : (
    <Pressable
      accessibilityLabel={spoken}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={({ pressed }) => [cellStyle, pressed ? styles.pressed : null]}
      testID={testID}
    >
      {body}
    </Pressable>
  );
};
