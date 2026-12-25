import { useHeaderHeight } from "expo-router/react-navigation";
import type { ComponentProps } from "react";
import { useMemo } from "react";
import { Animated } from "react-native";
import ScrollViewStickyHeader from "react-native/Libraries/Components/ScrollView/ScrollViewStickyHeader";

/**
 * A pinned heading that stops below the navigation bar. React Native pins to the top of the
 * scroll view, which runs behind the bar here, and doesn't count the space iOS adds for it.
 * Pass it as a list's `StickyHeaderComponent`.
 */
export const PinnedHeader = ({
  scrollAnimatedValue,
  ...props
}: ComponentProps<typeof ScrollViewStickyHeader>) => {
  const barHeight = useHeaderHeight();
  const belowBar = useMemo(
    () => Animated.add(scrollAnimatedValue, barHeight),
    [barHeight, scrollAnimatedValue]
  );
  return <ScrollViewStickyHeader {...props} scrollAnimatedValue={belowBar} />;
};
