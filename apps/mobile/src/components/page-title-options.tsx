import type { NativeStackNavigationOptions } from "expo-router";

import { PageTitle } from "./page-title";

/** Header options for a page's name with what it shows under it, once that is known. */
export const pageTitleOptions = (
  title: string,
  subtitle: string | undefined
): NativeStackNavigationOptions => ({
  title,
  headerTitle:
    subtitle === undefined
      ? undefined
      : () => <PageTitle subtitle={subtitle} title={title} />,
});
