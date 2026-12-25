import { useHeaderHeight } from "expo-router/react-navigation";
import type { ComponentProps } from "react";
import { useEffect, useMemo, useState } from "react";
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
  // Until the first scroll the value reads 0, though the list rests a bar's height above that.
  const [hasScrolled, setHasScrolled] = useState(false);
  // oxlint-disable-next-line react-doctor/effect-needs-cleanup -- cleaned up below; the rule doesn't know Animated's removeListener
  useEffect(() => {
    const listenerId = scrollAnimatedValue.addListener(() => {
      setHasScrolled(true);
    });
    return () => {
      scrollAnimatedValue.removeListener(listenerId);
    };
  }, [scrollAnimatedValue]);
  const belowBar = useMemo(
    () => Animated.add(scrollAnimatedValue, hasScrolled ? barHeight : 0),
    [barHeight, hasScrolled, scrollAnimatedValue]
  );
  return <ScrollViewStickyHeader {...props} scrollAnimatedValue={belowBar} />;
};
