import { StyleSheet, View } from "react-native";

import { Hairline } from "../../components/hairline";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";

const styles = StyleSheet.create({
  separator: {
    backgroundColor: colors.surfaceCard,
    marginHorizontal: Spacing.lg,
  },
});

/** Between two rows that draw their card themselves. */
export const RowSeparator = () => (
  <View style={styles.separator}>
    <Hairline color={colors.hairlineSubtle} />
  </View>
);
