import { StyleSheet } from "react-native";

import { colors } from "../design/colors";
import { LIST_PANE_WIDTH } from "./two-pane-layout";

const styles = StyleSheet.create({
  alone: { backgroundColor: colors.surfaceCanvas },
  beside: {
    alignSelf: "flex-start",
    backgroundColor: colors.surfaceCanvas,
    flex: 1,
    width: LIST_PANE_WIDTH,
  },
});

/** A list's own style in `TwoPane`, which makes room for the detail when both fit. */
export const listPaneStyle = (beside: boolean) =>
  beside ? styles.beside : styles.alone;
