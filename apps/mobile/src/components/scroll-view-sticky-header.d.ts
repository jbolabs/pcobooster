/** React Native ships this without types; only what `PinnedHeader` passes on is named. */
declare module "react-native/Libraries/Components/ScrollView/ScrollViewStickyHeader" {
  import type { ReactNode, Ref } from "react";
  import type { Animated, LayoutChangeEvent } from "react-native";

  const ScrollViewStickyHeader: (props: {
    children?: ReactNode;
    nextHeaderLayoutY?: number;
    onLayout: (event: LayoutChangeEvent) => void;
    ref?: Ref<unknown>;
    scrollAnimatedValue: Animated.Value | Animated.AnimatedAddition;
  }) => ReactNode;
  export default ScrollViewStickyHeader;
}
