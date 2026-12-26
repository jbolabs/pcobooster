import type { NativeStackNavigationOptions } from "expo-router";

import { colors } from "../design/colors";
import { PageTitle } from "./page-title";

/** Header options for a page's name with what it shows under it, once that is known. */
export const pageTitleOptions = (
  title: string,
  subtitle: string | undefined
): NativeStackNavigationOptions => ({
  title,
  // The canvas behind the title, as on a plan, so rows don't show through as they scroll.
  headerStyle: { backgroundColor: colors.surfaceCanvas },
  headerTitle:
    subtitle === undefined
      ? undefined
      : () => <PageTitle subtitle={subtitle} title={title} />,
});
