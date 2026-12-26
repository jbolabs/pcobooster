/** Leaves the key to a text field, which has its own undo for what was typed. */
export const outsideTextFields =
  (action: () => void) =>
  (event: KeyboardEvent): void => {
    const { target } = event;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    event.preventDefault();
    action();
  };
