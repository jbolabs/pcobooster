import type { ReactElement, ReactNode } from "react";
import { Platform, StyleSheet, View, useWindowDimensions } from "react-native";

import { EmptyState } from "../components/empty-state";
import { colors } from "../design/colors";
import { Metrics } from "../design/metrics";
import type { AppSymbolName } from "../design/symbols";
import { fitsTwoPanes, LIST_PANE_WIDTH } from "./two-pane-layout";

const styles = StyleSheet.create({
  detail: {
    backgroundColor: colors.surfaceCanvas,
    borderLeftColor: colors.hairlineSubtle,
    borderLeftWidth: Metrics.hairline,
    bottom: 0,
    left: LIST_PANE_WIDTH,
    position: "absolute",
    right: 0,
    top: 0,
  },
  empty: { flex: 1, justifyContent: "center" },
});

/** Whether this window shows a list and its detail side by side (iPad only). */
export const useTwoPanes = (): boolean => {
  const window = useWindowDimensions();
  return Platform.OS === "ios" && Platform.isPad && fitsTwoPanes(window);
};

/**
 * A list with its detail beside it when the window has room, and the list alone when it
 * doesn't. The list (styled with `listPaneStyle`) has no view around it: iOS collapses a large
 * title only with a scroll view it finds first in the screen. It is also the same element at
 * every size, so turning the iPad or sharing the screen keeps the list's place.
 */
export const TwoPane = ({
  list,
  detail,
}: {
  list: ReactElement;
  detail: ReactNode;
}) => {
  const beside = useTwoPanes();
  return (
    <>
      {list}
      {beside ? <View style={styles.detail}>{detail}</View> : null}
    </>
  );
};

/** The detail pane before anything is picked. */
export const NothingSelected = ({
  title,
  artwork,
}: {
  title: string;
  artwork: AppSymbolName;
}) => (
  <View style={styles.empty}>
    <EmptyState artwork={artwork} title={title} />
  </View>
);
