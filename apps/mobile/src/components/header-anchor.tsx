import type { Ref } from "react";
import { StyleSheet, View } from "react-native";
import type { HostInstance } from "react-native";

/** A header button is 44 points wide, 16 in from the screen's edge. */
const BUTTON_WIDTH = 44;
const EDGE = 16;

const styles = StyleSheet.create({
  anchor: { height: 1, position: "absolute", top: 0, width: BUTTON_WIDTH },
});

/**
 * The spot under a header button, for iPad's share window to point at: header buttons are native,
 * so no view of ours is in one. Render it after the screen's content.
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
    style={[styles.anchor, { right: EDGE + buttonsAfter * BUTTON_WIDTH }]}
  />
);
