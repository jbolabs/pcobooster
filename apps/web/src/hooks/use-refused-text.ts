import { useState } from "react";

/** Text Planning Center refused, held by plan item and field so nobody types it twice. */
export interface RefusedText {
  /** The text to show in place of `saved`, until a retry from anywhere saves it. */
  textOf: (itemId: string, field: string, saved: string) => string | undefined;
  /** Runs `write`, keeping `text` for the field when it fails. */
  save: (
    itemId: string,
    field: string,
    text: string,
    write: () => Promise<void>
  ) => Promise<void>;
}

const keyOf = (itemId: string, field: string) => `${itemId}:${field}`;

export const useRefusedText = (): RefusedText => {
  const [refused, setRefused] = useState<
    Readonly<Record<string, string | undefined>>
  >({});

  return {
    textOf: (itemId, field, saved) => {
      const text = refused[keyOf(itemId, field)];
      return text?.trim() === saved.trim() ? undefined : text;
    },
    save: async (itemId, field, text, write) => {
      const key = keyOf(itemId, field);
      setRefused((current) => ({ ...current, [key]: undefined }));
      try {
        await write();
      } catch {
        setRefused((current) => ({ ...current, [key]: text }));
      }
    },
  };
};
