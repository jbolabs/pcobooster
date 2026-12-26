import type { NativeStackNavigationOptions } from "expo-router";

import { colors } from "../design/colors";

/**
 * A header whose large title opens over the content. iOS puts the canvas behind it once content
 * scrolls under, so rows don't show through. At rest it has no color, which would hide the title.
 */
export const largeTitleOptions: NativeStackNavigationOptions = {
  headerLargeStyle: { backgroundColor: "transparent" },
  headerLargeTitleEnabled: true,
  headerLargeTitleShadowVisible: false,
  headerStyle: { backgroundColor: colors.surfaceCanvas },
  headerTransparent: true,
};

/** The same header for a list with its detail beside it, where either can scroll under it. */
export const besideDetailOptions: NativeStackNavigationOptions = {
  headerLargeStyle: { backgroundColor: colors.surfaceCanvas },
  headerLargeTitleEnabled: false,
};
