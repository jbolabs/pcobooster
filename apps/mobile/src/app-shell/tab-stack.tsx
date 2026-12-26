import { Stack } from "expo-router";
import type { NativeStackNavigationOptions } from "expo-router";
import type { ReactElement, ReactNode } from "react";

import { colors } from "../design/colors";
import { HeaderBacking } from "./header-backing";
import { tabRootOptions } from "./tab-root-options";

/** Every tab's native stack: canvas content, ink header items, minimal back buttons. */
const stackOptions: NativeStackNavigationOptions = {
  contentStyle: { backgroundColor: colors.surfaceCanvas },
  headerBackButtonDisplayMode: "minimal",
  headerShadowVisible: false,
  headerTintColor: colors.ink,
  // Without one, a page that is still loading shows its route's name.
  title: "",
};

/** Screens without their own header color run under the header, which needs the canvas behind it. */
const screenLayout = ({
  children,
  options,
}: {
  children: ReactElement;
  options: NativeStackNavigationOptions;
}): ReactElement =>
  options.headerStyle === undefined && options.headerShown !== false ? (
    <>
      {children}
      <HeaderBacking />
    </>
  ) : (
    children
  );

/** One tab's stack, its root titled `title`; children set options of its other routes. */
export const TabStack = ({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) => (
  <Stack screenLayout={screenLayout} screenOptions={stackOptions}>
    <Stack.Screen name="index" options={tabRootOptions(title)} />
    {children}
  </Stack>
);
