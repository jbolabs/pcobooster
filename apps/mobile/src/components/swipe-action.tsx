import type { ReactNode } from "react";
import { Pressable, StyleSheet } from "react-native";
import type { ColorValue } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";

import { AppText } from "../design/app-text";
import type { AppSymbolName } from "../design/symbols";
import { Glyph } from "./glyph";

const ACTION_WIDTH = 88;
/** iOS draws swipe action titles and symbols white on their tint, in both appearances. */
const ACTION_LABEL = "#FFFFFF";
const styles = StyleSheet.create({
  actions: { flexDirection: "row" },
  action: {
    width: ACTION_WIDTH,
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
  },
});

/** One button behind a swiped row. */
export const SwipeActionButton = ({
  testID,
  title,
  symbol,
  tint,
  onPress,
}: {
  testID: string;
  title: string;
  symbol: AppSymbolName;
  tint: ColorValue;
  onPress: () => void;
}) => (
  <Pressable
    testID={testID}
    accessibilityRole="button"
    accessibilityLabel={`${title} with swipe`}
    onPress={onPress}
    style={[styles.action, { backgroundColor: tint }]}
  >
    <Glyph symbol={symbol} size={20} color={ACTION_LABEL} />
    <AppText
      font="footnote"
      weight="semibold"
      color={ACTION_LABEL}
      numberOfLines={1}
      adjustsFontSizeToFit
    >
      {title}
    </AppText>
  </Pressable>
);

/** Gesture Handler 3 keeps both action containers mounted; closed actions must stay invisible. */
export const SwipeActionContainer = ({
  progress,
  children,
}: {
  progress: SharedValue<number>;
  children: ReactNode;
}) => {
  const visibility = useAnimatedStyle(() => ({
    opacity: progress.value > 0 ? 1 : 0,
  }));
  return (
    <Animated.View style={[styles.actions, visibility]}>
      {children}
    </Animated.View>
  );
};
