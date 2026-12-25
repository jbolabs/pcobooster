import { findNodeHandle } from "react-native";
import type { HostInstance } from "react-native";

import { isPad } from "../app-shell/is-pad";

/** Where a view is in the window. */
export interface AnchorRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/*
 * What iPad's share window points at; without it the window opens mid-screen. iPhone slides its
 * sheet up from the bottom, so it gets none.
 */

/** For React Native's `Share`. */
export const anchorTag = (view: HostInstance | null): number | undefined =>
  isPad ? (findNodeHandle(view) ?? undefined) : undefined;

/** For `expo-sharing`. */
export const anchorRect = (
  view: HostInstance | null
): AnchorRect | undefined => {
  if (!isPad || view === null) {
    return undefined;
  }
  const { x, y, width, height } = view.getBoundingClientRect();
  return { x, y, width, height };
};
