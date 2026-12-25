import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { takeTouch } from "./action-sheet";

const styles = StyleSheet.create({ root: { flex: 1 } });

/** Wraps the app once, so an action sheet knows what was pressed to open or close it. */
export const ActionSheetAnchor = ({ children }: { children: ReactNode }) => (
  <View onStartShouldSetResponderCapture={takeTouch} style={styles.root}>
    {children}
  </View>
);
