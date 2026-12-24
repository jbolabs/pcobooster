/** A dialog or drawer on screen owns the keyboard; page shortcuts wait for it to close. */
export const overlayIsOpen = (): boolean =>
  document.querySelector(
    '[data-slot="dialog-content"], [data-slot="drawer-content"]'
  ) !== null;
