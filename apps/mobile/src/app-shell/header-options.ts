import type { NativeStackNavigationOptions } from "expo-router";

import { colors } from "../design/colors";

/**
 * Every tab page's header, unless it sets another: content runs under it, with the canvas behind
 * it so rows don't show through it or the clock.
 */
export const headerOptions: NativeStackNavigationOptions = {
  headerStyle: { backgroundColor: colors.surfaceCanvas },
  headerTransparent: true,
};

/** A header whose content starts below it, so its lists can pin headings the normal way. */
export const solidHeaderOptions: NativeStackNavigationOptions = {
  headerStyle: { backgroundColor: colors.surfaceCanvas },
  // Undoes `headerOptions`.
  headerTransparent: undefined,
};

/** A large title over the content. At rest the header has no color, which would hide the title. */
export const largeTitleOptions: NativeStackNavigationOptions = {
  headerLargeStyle: { backgroundColor: "transparent" },
  headerLargeTitleEnabled: true,
  headerLargeTitleShadowVisible: false,
};

/** The same page as a list with its detail beside it, where either can scroll under the header. */
export const besideDetailOptions: NativeStackNavigationOptions = {
  headerLargeStyle: { backgroundColor: colors.surfaceCanvas },
  headerLargeTitleEnabled: false,
};
