import type { NativeStackNavigationOptions } from "expo-router";

import { colors } from "../design/colors";
import { largeTitleOptions } from "./large-title-options";

/** A tab root's title: large, over the canvas, collapsing into the bar as content scrolls. */
export const tabRootOptions = (
  title: string
): NativeStackNavigationOptions => ({
  ...largeTitleOptions,
  title,
  headerLargeTitleStyle: { color: colors.ink },
  headerTitleStyle: { color: colors.ink },
});
