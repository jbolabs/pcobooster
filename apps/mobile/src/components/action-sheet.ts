import { ActionSheetIOS } from "react-native";
import type {
  ActionSheetIOSOptions,
  GestureResponderEvent,
} from "react-native";

/** React Native's number for the view under the finger last. */
let touchedView: number | undefined;
/** Whether an action sheet or a share window is up. */
let isOpen = false;

/**
 * Remembers what was pressed; `ActionSheetAnchor` calls it for every touch in the app. Answers
 * whether the touch only closes an open sheet: on iPad a tap outside the sheet also reaches the
 * page, where it could press a button nobody aimed at.
 */
export const takeTouch = (event: GestureResponderEvent): boolean => {
  if (isOpen) {
    // One touch at most, so a sheet that never reports back can't block the page.
    isOpen = false;
    return true;
  }
  const view = Number(event.nativeEvent.target);
  touchedView = Number.isInteger(view) ? view : undefined;
  return false;
};

/**
 * The system's action sheet, for choices opened by a press on the page. iPad points it at what
 * was pressed (without an anchor it floats mid-screen); iPhone slides it up as always.
 */
export const showActionSheet = (
  options: Omit<ActionSheetIOSOptions, "anchor">,
  onChoose: (index: number) => void
): void => {
  isOpen = true;
  ActionSheetIOS.showActionSheetWithOptions(
    { ...options, anchor: touchedView },
    (index) => {
      isOpen = false;
      onChoose(index);
    }
  );
};

/** Runs `share`, whose window closes on a tap outside it as an action sheet does. */
export const whileSharing = async <Answer>(
  share: () => Promise<Answer>
): Promise<Answer> => {
  isOpen = true;
  try {
    return await share();
  } finally {
    isOpen = false;
  }
};
