import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { resolvedTokenColor, useColorVariant } from "../design/colors";
import { Spacing } from "../design/metrics";
import { GlassButtonStack } from "./glass-button";
import type { GlassAction } from "./glass-button";

const FADE_HEIGHT = 20;

const styles = StyleSheet.create({
  bar: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm },
  fade: {
    height: FADE_HEIGHT,
    left: 0,
    pointerEvents: "none",
    position: "absolute",
    right: 0,
    top: -FADE_HEIGHT,
  },
});

interface BottomActionBarProps {
  /** Primary first. Destructive actions such as Remove are full-width buttons too. */
  readonly actions: readonly GlassAction[];
  /** Off while something other than the scrolling content sits right above the bar. */
  readonly fadesContent?: boolean;
}

/**
 * Sheet and dialog actions. On iPhone they stack as full-width glass buttons pinned to the bottom
 * of the sheet, destructive ones included (product rule). Pin it with the screen's
 * `unstable_sheetFooter` option, or place it last in a sheet's layout.
 */
export const BottomActionBar = ({
  actions,
  fadesContent = true,
}: BottomActionBarProps) => {
  const variant = useColorVariant();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bar,
        // Above the home indicator, like SwiftUI's `safeAreaBar` with 8 pt padding.
        { paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
      {/* Content scrolls out under the bar softly instead of being cut off in a line. */}
      {fadesContent ? (
        <View
          style={[
            styles.fade,
            {
              experimental_backgroundImage: `linear-gradient(to bottom, ${resolvedTokenColor("surfaceCanvas", variant, 0)}, ${resolvedTokenColor("surfaceCanvas", variant)})`,
            },
          ]}
        />
      ) : null}
      <GlassButtonStack actions={actions} />
    </View>
  );
};
