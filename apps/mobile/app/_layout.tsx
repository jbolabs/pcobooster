import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { LogBox, useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { AppProviders } from "../src/app-shell/app-providers";
import { LaunchRoute } from "../src/app-shell/launch-route";
import { useSession } from "../src/app-shell/session";
import { ActionSheetAnchor } from "../src/components/action-sheet-anchor";
import { colors } from "../src/design/colors";
import { RenderProbe } from "../src/diagnostics/render-probe";
import { launchOptions } from "../src/harness/current-launch-options";

/** Render failures anywhere in the app: reported, with a way to try again. */
export { RenderFailure as ErrorBoundary } from "../src/diagnostics/render-failure";

if (launchOptions.mock) {
  // Development warnings would cover the tab bar in fixture screenshots.
  LogBox.ignoreAllLogs();
}

const styles = { root: { flex: 1 } } as const;

/**
 * Signed in: the tabs, the account sheet, and (development) the design system gallery. Signed
 * out: the sign-in screen. Guards swap the two, so a sign-out lands on sign-in.
 */
const RootStack = () => {
  const { isSignedIn } = useSession();
  return (
    <>
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: colors.surfaceCanvas },
          headerShown: false,
        }}
      >
        <Stack.Protected guard={isSignedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="lineup-person"
            options={{
              presentation: "formSheet",
              // Tall enough for everything above the pinned Unschedule button.
              sheetAllowedDetents: [0.6, 1],
              sheetGrabberVisible: true,
              headerShown: true,
              title: "",
              headerShadowVisible: false,
              headerTintColor: colors.ink,
              contentStyle: { backgroundColor: colors.surfaceCanvas },
            }}
          />
          <Stack.Screen
            name="new-plan"
            options={{
              presentation: "formSheet",
              sheetAllowedDetents: [1],
              sheetGrabberVisible: true,
              headerShown: true,
              title: "New plan",
              headerShadowVisible: false,
              headerTintColor: colors.ink,
              headerTitleStyle: { color: colors.ink },
              contentStyle: { backgroundColor: colors.surfaceCanvas },
            }}
          />
          <Stack.Screen
            name="account"
            options={{
              presentation: "formSheet",
              sheetAllowedDetents: [1],
              sheetGrabberVisible: true,
              headerShown: true,
              title: "Account",
              headerShadowVisible: false,
              headerTintColor: colors.ink,
              headerTitleStyle: { color: colors.ink },
              contentStyle: { backgroundColor: colors.surfaceCanvas },
            }}
          />
          <Stack.Screen
            name="account-access"
            options={{
              headerShown: true,
              title: "Your access",
              presentation: "formSheet",
              sheetGrabberVisible: true,
            }}
          />
          <Stack.Screen
            name="account-feedback"
            options={{
              headerShown: true,
              title: "Send feedback",
              presentation: "formSheet",
              sheetGrabberVisible: true,
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!isSignedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Protected guard={__DEV__}>
          <Stack.Screen name="gallery" />
          <Stack.Screen
            name="gallery-sheet"
            options={{
              presentation: "formSheet",
              sheetAllowedDetents: [0.5, 1],
              sheetGrabberVisible: true,
              contentStyle: { backgroundColor: colors.surfaceCanvas },
            }}
          />
        </Stack.Protected>
      </Stack>
      <LaunchRoute isSignedIn={isSignedIn} />
      <RenderProbe />
    </>
  );
};

/**
 * The navigation theme follows the system appearance: the native stack sets the header's
 * `overrideUserInterfaceStyle` from `theme.dark`, so without it header items stay light in dark
 * mode.
 */
const RootLayout = () => {
  const isDark = useColorScheme() === "dark";
  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
        <AppProviders>
          <ActionSheetAnchor>
            <RootStack />
          </ActionSheetAnchor>
        </AppProviders>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
};

export default RootLayout;
