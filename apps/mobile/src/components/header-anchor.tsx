import { useHeaderHeight } from "expo-router/react-navigation";
import type { Ref } from "react";
import { StyleSheet, View } from "react-native";
import type { HostInstance } from "react-native";

/** iPad's round header buttons: the last one starts 12 points in, and each is 56 from the next. */
const BUTTON_WIDTH = 44;
const BUTTON_STEP = 56;
const EDGE = 12;

const styles = StyleSheet.create({
  anchor: { height: 1, position: "absolute", width: BUTTON_WIDTH },
});

/**
 * The spot under a header button, for iPad's share window to point at: header buttons are native,
 * so no view of ours is in one. Render it after the screen's content, which runs under the header.
 */
export const HeaderAnchor = ({
  ref,
  buttonsAfter = 0,
}: {
  ref: Ref<HostInstance>;
  /** How many header buttons are to the right of this one. */
  buttonsAfter?: number;
}) => {
  const top = useHeaderHeight();
  return (
    <View
      collapsable={false}
      pointerEvents="none"
      ref={ref}
      style={[styles.anchor, { right: EDGE + buttonsAfter * BUTTON_STEP, top }]}
    />
  );
};
