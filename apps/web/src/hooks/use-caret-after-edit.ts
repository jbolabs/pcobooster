import { useCallback, useRef } from "react";
import type { RefObject } from "react";

export interface CaretAfterEdit {
  /** Call when a menu item edits the text. */
  readonly handleEdit: () => void;
  /** Give this to the menu. */
  readonly handleOpenChange: (open: boolean) => void;
  /** Give this to the menu's content, and to a submenu's that holds the items. */
  readonly finalFocus: () => HTMLElement | true;
}

/** Closing a menu returns focus to its button, or to the text when an item edited it. */
export const useCaretAfterEdit = (
  textareaRef: RefObject<HTMLTextAreaElement | null>
): CaretAfterEdit => {
  const edited = useRef(false);
  const handleEdit = useCallback(() => {
    edited.current = true;
  }, []);
  // Cleared on opening, because a closing menu may ask for its focus more than once.
  const handleOpenChange = useCallback((open: boolean) => {
    if (open) {
      edited.current = false;
    }
  }, []);
  const finalFocus = useCallback(
    () => (edited.current ? (textareaRef.current ?? true) : true),
    [textareaRef]
  );
  return { handleEdit, handleOpenChange, finalFocus };
};
