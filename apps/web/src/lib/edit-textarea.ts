/** Replaces `from` to `to` in a textarea with `insert`. */
export interface TextareaEdit {
  readonly from: number;
  readonly to: number;
  readonly insert: string;
}

/**
 * Makes an edit as if it were typed, so React hears of it and the browser's own undo takes it
 * back. The caret ends up after the new text.
 */
export const editTextarea = (
  textarea: HTMLTextAreaElement,
  { from, to, insert }: TextareaEdit
): void => {
  textarea.focus();
  textarea.setSelectionRange(from, to);
  // Setting the text any other way erases the undo history, and nothing replaces this yet.
  const command = insert === "" ? "delete" : "insertText";
  // oxlint-disable-next-line typescript/no-deprecated -- the only edit a browser can undo
  if (document.execCommand(command, false, insert)) {
    return;
  }
  textarea.setRangeText(insert, from, to, "end");
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
};
