import type { Ref } from "react";
import { StyleSheet, View } from "react-native";
import type { HostInstance } from "react-native";
import { initialWindowMetrics } from "react-native-safe-area-context";

/** iPad's round header buttons: the last one starts 12 points in, and each is 56 from the next. */
const BUTTON_SIZE = 44;
const BUTTON_STEP = 56;
const EDGE = 12;

const styles = StyleSheet.create({
  anchor: {
    height: BUTTON_SIZE,
    position: "absolute",
    top: initialWindowMetrics?.insets.top ?? 0,
    width: BUTTON_SIZE,
  },
});

/**
 * The spot behind a header button, for iPad's share window to point at: header buttons are native,
 * so no view of ours is in one. Render it after the content of a screen that runs under its
 * header, as every screen does without `solidHeaderOptions`.
 */
export const HeaderAnchor = ({
  ref,
  buttonsAfter = 0,
}: {
  ref: Ref<HostInstance>;
  /** How many header buttons are to the right of this one. */
  buttonsAfter?: number;
}) => (
  <View
    collapsable={false}
    pointerEvents="none"
    ref={ref}
    style={[styles.anchor, { right: EDGE + buttonsAfter * BUTTON_STEP }]}
  />
);
