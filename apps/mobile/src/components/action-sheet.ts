import { ActionSheetIOS } from "react-native";
import type {
  ActionSheetIOSOptions,
  GestureResponderEvent,
} from "react-native";

/** React Native's number for the view under the finger last. */
let touchedView: number | undefined;

/** Remembers what was pressed; `ActionSheetAnchor` calls it for every touch in the app. */
export const recordTouch = (event: GestureResponderEvent): void => {
  const view = Number(event.nativeEvent.target);
  touchedView = Number.isInteger(view) ? view : undefined;
};

/**
 * The system's action sheet, for choices opened by a press on the page. iPad points it at what
 * was pressed (without an anchor it floats mid-screen); iPhone slides it up as always.
 */
export const showActionSheet = (
  options: Omit<ActionSheetIOSOptions, "anchor">,
  onChoose: (index: number) => void
): void => {
  ActionSheetIOS.showActionSheetWithOptions(
    { ...options, anchor: touchedView },
    onChoose
  );
};
