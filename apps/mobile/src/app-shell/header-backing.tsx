import { useAnimatedHeaderHeight } from "expo-router/native-stack";
import { useMemo } from "react";
import { Animated, StyleSheet } from "react-native";

import { colors } from "../design/colors";

/** Taller than any header, so moving it up leaves exactly the header's height on screen. */
const BACKING_HEIGHT = 480;

const styles = StyleSheet.create({
  backing: {
    backgroundColor: colors.surfaceCanvas,
    height: BACKING_HEIGHT,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
});

/**
 * The canvas behind a header that content scrolls under, so rows don't show through it or the
 * clock. It follows the header natively as its large title and search field come and go. Render it
 * after the screen: iOS collapses a large title with the first scroll view.
 */
export const HeaderBacking = () => {
  const headerHeight = useAnimatedHeaderHeight();
  const translateY = useMemo(
    () => Animated.subtract(headerHeight, BACKING_HEIGHT),
    [headerHeight]
  );
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.backing, { transform: [{ translateY }] }]}
    />
  );
};
