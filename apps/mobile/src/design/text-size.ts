import { useWindowDimensions } from "react-native";

const ACCESSIBILITY_FONT_SCALE = 1.6;

/** Whether text is at an accessibility size, where a label and its value no longer share a line. */
export const useAccessibilityTextSize = (): boolean =>
  useWindowDimensions().fontScale >= ACCESSIBILITY_FONT_SCALE;
