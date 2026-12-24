import type { ReactElement, ReactNode } from "react";
import { Platform, StyleSheet, View, useWindowDimensions } from "react-native";

import { EmptyState } from "../components/empty-state";
import { colors } from "../design/colors";
import { Metrics } from "../design/metrics";
import type { AppSymbolName } from "../design/symbols";
import { fitsTwoPanes, LIST_PANE_WIDTH } from "./two-pane-layout";

const styles = StyleSheet.create({
  detail: { flex: 1 },
  empty: { flex: 1, justifyContent: "center" },
  list: { flex: 1 },
  listBeside: {
    borderRightColor: colors.hairlineSubtle,
    borderRightWidth: Metrics.hairline,
    width: LIST_PANE_WIDTH,
  },
  panes: {
    backgroundColor: colors.surfaceCanvas,
    flex: 1,
    flexDirection: "row",
  },
});

/** Whether this window shows a list and its detail side by side (iPad only). */
export const useTwoPanes = (): boolean => {
  const window = useWindowDimensions();
  return Platform.OS === "ios" && Platform.isPad && fitsTwoPanes(window);
};

/**
 * A list with its detail beside it when the window has room, and the list alone when it
 * doesn't. iPad keeps one tree at every size, so turning it or sharing the screen keeps the
 * list's place; iPhone draws the list bare, which its large title and tab bar scroll with.
 */
export const TwoPane = ({
  list,
  detail,
}: {
  list: ReactElement;
  detail: ReactNode;
}) => {
  const beside = useTwoPanes();
  if (!(Platform.OS === "ios" && Platform.isPad)) {
    return list;
  }
  return (
    <View style={styles.panes}>
      <View style={beside ? styles.listBeside : styles.list}>{list}</View>
      {beside ? <View style={styles.detail}>{detail}</View> : null}
    </View>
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
