const OPEN_POPOVER = '[data-slot="popover-content"][data-open]';

/**
 * Finishes what someone is editing, as clicking elsewhere would: fields save when they lose
 * focus, and small editors when they close.
 */
export const finishTyping = (): void => {
  const field = document.activeElement;
  if (
    field instanceof HTMLInputElement ||
    field instanceof HTMLTextAreaElement
  ) {
    field.blur();
  }
  document
    .querySelector(OPEN_POPOVER)
    ?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
    );
};
