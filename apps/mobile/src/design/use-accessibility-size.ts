import { useWindowDimensions } from "react-native";

/** Text sizes from here up are accessibility sizes (Swift `isAccessibilitySize`). */
const ACCESSIBILITY_FONT_SCALE = 1.6;

/** Whether text is so large that things side by side should stack instead. */
export const useIsAccessibilitySize = (): boolean =>
  useWindowDimensions().fontScale >= ACCESSIBILITY_FONT_SCALE;
