import { StyleSheet, View } from "react-native";

import { Hairline } from "../../components/hairline";
import { colors } from "../../design/colors";

const styles = StyleSheet.create({
  line: { left: 0, position: "absolute", right: 0, top: 0 },
});

/**
 * The line above every row but the first, for rows that draw their card themselves. It is inside
 * the row: between two rows, the next one's background can round over it.
 */
export const RowLine = () => (
  <View style={styles.line}>
    <Hairline color={colors.hairlineSubtle} />
  </View>
);
