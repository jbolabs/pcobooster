import { useHeaderHeight } from "expo-router/react-navigation";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "../design/colors";

/** iOS's bar of round buttons, without the large title and search field that open below it. */
const BAR_HEIGHT = 54;

const styles = StyleSheet.create({
  backing: {
    backgroundColor: colors.surfaceCanvas,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
});

/**
 * The canvas behind a header that content scrolls under, so rows don't show through it or the
 * clock. Render it after the screen: iOS collapses a large title with the first scroll view.
 */
export const HeaderBacking = () => {
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="none"
      style={[
        styles.backing,
        { height: Math.min(headerHeight, insets.top + BAR_HEIGHT) },
      ]}
    />
  );
};
