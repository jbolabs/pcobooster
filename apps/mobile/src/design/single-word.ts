import { lineLimit, minimumScaleFactor } from "@expo/ui/swift-ui/modifiers";

export const SMALLEST_WORD_SCALE = 0.7;

/** Shrinks a one-word label that is wider than its line, which SwiftUI would break mid-word. */
export const keepWordWhole = (label: string) =>
  label.includes(" ")
    ? []
    : [lineLimit(1), minimumScaleFactor(SMALLEST_WORD_SCALE)];
