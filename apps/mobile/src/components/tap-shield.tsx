import { useEffect, useState } from "react";
import { View } from "react-native";
import { FullWindowOverlay } from "react-native-screens";

const DOUBLE_TAP_MS = 500;

/**
 * Catches the second half of a double tap, over the whole window including the tab bar, so it
 * can't press whatever took the place of a button that just went away. Mount it with a new `key`
 * for each press it follows. VoiceOver never meets it.
 */
export const TapShield = () => {
  const [up, setUp] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => {
      setUp(false);
    }, DOUBLE_TAP_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return up ? (
    <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>
      <View
        collapsable={false}
        accessibilityElementsHidden
        style={{ flex: 1 }}
      />
    </FullWindowOverlay>
  ) : null;
};
