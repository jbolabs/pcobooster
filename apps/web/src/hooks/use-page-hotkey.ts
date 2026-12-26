import { useHotkey } from "@tanstack/react-hotkeys";
import type { RegisterableHotkey } from "@tanstack/react-hotkeys";

import { overlayIsOpen } from "@/lib/overlay-open";

interface PageHotkeyOptions {
  readonly enabled?: boolean;
  /** Once a press, however long the key is held. */
  readonly requireReset?: boolean;
  /** Whether the press belongs to what has focus instead. */
  readonly isTaken?: (event: KeyboardEvent) => boolean;
}

/** A key for the page, left to a text field, and to a dialog or drawer open over the page. */
export const usePageHotkey = (
  binding: RegisterableHotkey,
  action: (event: KeyboardEvent) => void,
  { enabled = true, requireReset = false, isTaken }: PageHotkeyOptions = {}
): void => {
  useHotkey(
    binding,
    (event) => {
      if (!overlayIsOpen() && isTaken?.(event) !== true) {
        event.preventDefault();
        action(event);
      }
    },
    {
      enabled,
      requireReset,
      ignoreInputs: true,
      preventDefault: false,
      stopPropagation: false,
    }
  );
};
