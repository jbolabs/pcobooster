import type { NativeStackNavigationOptions } from "expo-router";

import { tabRootOptions } from "../../app-shell/tab-root-options";

/** Sets and Rotation stand in the library's place, so nothing slides and nothing goes back. */
export const songsViewOptions: NativeStackNavigationOptions = {
  ...tabRootOptions("Songs"),
  animation: "none",
  gestureEnabled: false,
  headerBackVisible: false,
};
