import { useBlocker } from "@tanstack/react-router";

import { topOpenLayer } from "@/lib/open-layer";

/**
 * Makes the browser's Back button close an open dialog, drawer or phone menu and stay on the
 * page, as Back does in a phone app. It sends the Escape key, so each one closes its own way:
 * drafts are kept, and nested ones close one at a time.
 */
export const BackClosesLayer = () => {
  useBlocker({
    shouldBlockFn: ({ action }) => {
      const layer = action === "BACK" ? topOpenLayer() : undefined;
      layer?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      );
      return layer !== undefined;
    },
    enableBeforeUnload: false,
  });
  return null;
};
