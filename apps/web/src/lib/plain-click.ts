import type { MouseEvent } from "react";

/** A click that opens a link here, not one asking for a new tab, a new window, or a download. */
export const isPlainClick = (
  event: Pick<
    MouseEvent,
    "altKey" | "button" | "ctrlKey" | "metaKey" | "shiftKey"
  >
): boolean =>
  event.button === 0 &&
  !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
