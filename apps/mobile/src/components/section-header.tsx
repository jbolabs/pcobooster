import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { AppText } from "../design/app-text";
import { colors } from "../design/colors";
import { Spacing } from "../design/metrics";
import { useIsAccessibilitySize } from "../design/use-accessibility-size";

const styles = StyleSheet.create({
  accessory: { marginLeft: "auto" },
  title: { flexShrink: 1 },
  row: { alignItems: "baseline", flexDirection: "row", gap: Spacing.sm },
});

interface SectionHeaderProps {
  readonly title: string;
  readonly count?: number;
  /** A trailing control or label, such as "Filter". */
  readonly accessory?: ReactNode;
}

/**
 * A quiet section label, Linear style: sentence-case medium text in secondary ink with an
 * optional tabular count in tertiary ink, and an optional trailing accessory. No filled bars,
 * no uppercase.
 */
export const SectionHeader = ({
  title,
  count,
  accessory,
}: SectionHeaderProps) => {
  const isAccessibilitySize = useIsAccessibilitySize();
  return (
    <View
      accessibilityLabel={count === undefined ? title : `${title}, ${count}`}
      accessibilityRole="header"
      accessible
      style={styles.row}
    >
      <AppText
        color={colors.inkSecondary}
        font="sectionLabel"
        numberOfLines={isAccessibilitySize ? 2 : 1}
        style={styles.title}
      >
        {title}
      </AppText>
      {count === undefined ? null : (
        <AppText
          color={colors.inkTertiary}
          font="subheadline"
          numberOfLines={1}
          tabular
        >
          {count}
        </AppText>
      )}
      {accessory === undefined ? null : (
        <View style={styles.accessory}>{accessory}</View>
      )}
    </View>
  );
};
