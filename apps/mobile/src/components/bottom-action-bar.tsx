import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Spacing } from "../design/metrics";
import { EdgeFade } from "./edge-fade";
import { GlassButtonStack } from "./glass-button";
import type { GlassAction } from "./glass-button";

const styles = StyleSheet.create({
  bar: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm },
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
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bar,
        // Above the home indicator, like SwiftUI's `safeAreaBar` with 8 pt padding.
        { paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
      {fadesContent ? <EdgeFade edge="above" /> : null}
      <GlassButtonStack actions={actions} />
    </View>
  );
};
