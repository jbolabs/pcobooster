import { StyleSheet, Switch, View } from "react-native";
import type { ColorValue } from "react-native";

import { AppText } from "../design/app-text";
import { colors } from "../design/colors";
import { Metrics, Spacing } from "../design/metrics";

const styles = StyleSheet.create({
  control: { alignSelf: "center" },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget,
  },
  text: { flex: 1 },
});

/** Something that can be on or off, with an optional second line. */
export const SwitchRow = ({
  name,
  detail,
  detailColor = colors.inkSecondary,
  selected,
  disabled,
  onToggle,
  testID,
}: {
  name: string;
  detail?: string;
  detailColor?: ColorValue;
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
  testID?: string;
}) => (
  <View style={styles.row}>
    <View style={styles.text}>
      <AppText font="rowTitle">{name}</AppText>
      {detail === undefined ? null : (
        <AppText font="meta" color={detailColor}>
          {detail}
        </AppText>
      )}
    </View>
    <Switch
      accessibilityLabel={detail === undefined ? name : `${name}, ${detail}`}
      disabled={disabled}
      onValueChange={onToggle}
      style={styles.control}
      testID={testID}
      value={selected}
    />
  </View>
);
