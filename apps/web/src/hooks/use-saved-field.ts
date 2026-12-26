import { useState } from "react";
import type { FocusEvent } from "react";

type TextField = HTMLInputElement | HTMLTextAreaElement;

/**
 * A text field that saves as it is left and shows what is saved, whoever changed it. While someone
 * is in the field a new saved text waits until they leave: swapping it in would take their words
 * and the focus, and the next letters would then run the page's shortcuts.
 */
export const useSavedField = <Field extends TextField>(
  saved: string,
  /** Hears the text when the field is left, if it was changed there. */
  onSave: (text: string) => void
) => {
  const [visit, setVisit] = useState<{ shown: string; text: string } | null>(
    null
  );
  const shown = visit?.shown ?? saved;
  return {
    /** Remounts the field when the saved text changes, so the field shows it. */
    key: shown,
    props: {
      defaultValue: shown,
      onFocus: (event: FocusEvent<Field>) => {
        setVisit({ shown, text: event.currentTarget.value });
      },
      onBlur: (event: FocusEvent<Field>) => {
        const text = event.currentTarget.value;
        setVisit(null);
        if (text !== (visit?.text ?? saved)) {
          onSave(text);
        }
      },
    },
  };
};
