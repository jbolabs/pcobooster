import { Stack } from "expo-router";
import type { NativeStackNavigationOptions } from "expo-router";
import type { ReactNode } from "react";

import { colors } from "../design/colors";
import { headerOptions } from "./header-options";
import { tabRootOptions } from "./tab-root-options";

/** Every tab's native stack: canvas content, ink header items, minimal back buttons. */
const stackOptions: NativeStackNavigationOptions = {
  ...headerOptions,
  contentStyle: { backgroundColor: colors.surfaceCanvas },
  headerBackButtonDisplayMode: "minimal",
  headerShadowVisible: false,
  headerTintColor: colors.ink,
  // Without one, a page that is still loading shows its route's name.
  title: "",
};

/** One tab's stack, its root titled `title`; children set options of its other routes. */
export const TabStack = ({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) => (
  <Stack screenOptions={stackOptions}>
    <Stack.Screen name="index" options={tabRootOptions(title)} />
    {children}
  </Stack>
);
