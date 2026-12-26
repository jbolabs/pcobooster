import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";

import { AppText } from "../design/app-text";
import { colors } from "../design/colors";
import { Spacing } from "../design/metrics";

/** Cells wrap to a new row below these widths, which grow with the text size. */
const CELL_MIN_WIDTH = { regular: 132, compact: 104 } as const;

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
}

/** One figure: its label, the value, and an optional caption. */
export const CardCell = ({
  label,
  value,
  caption = null,
  spokenValue = value,
  width = "regular",
}: CardCellProps) => {
  const { fontScale, width: windowWidth } = useWindowDimensions();
  return (
    <View
      accessibilityLabel={[label, spokenValue, caption]
        .filter((part) => part !== null)
        .join(", ")}
      accessible
      style={[
        styles.cell,
        {
          // Never wider than a card, which would cut the label off.
          minWidth: Math.min(
            CELL_MIN_WIDTH[width] * Math.max(1, fontScale),
            windowWidth - 2 * Spacing.lg
          ),
        },
      ]}
    >
      <AppText color={colors.inkSecondary} font="meta">
        {label}
      </AppText>
      <AppText font="title3" tabular weight="semibold">
        {value}
      </AppText>
      {caption === null ? null : (
        <AppText color={colors.inkSecondary} font="meta" numberOfLines={2}>
          {caption}
        </AppText>
      )}
    </View>
  );
};
