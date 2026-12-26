// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { useSavedField } from "@/hooks/use-saved-field";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const Notes = ({
  saved,
  onSave,
}: {
  saved: string;
  onSave: (text: string) => void;
}) => {
  const field = useSavedField<HTMLTextAreaElement>(saved, onSave);
  return createElement("textarea", { key: field.key, ...field.props });
};

/** A notes field showing `first`, and a way for Planning Center to answer with other text. */
const showNotes = (first: string) => {
  const sent: string[] = [];
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const answer = (saved: string) => {
    act(() => {
      root.render(
        createElement(Notes, {
          saved,
          onSave: (text) => {
            sent.push(text);
          },
        })
      );
    });
  };
  answer(first);
  const field = () => {
    const found = container.querySelector("textarea");
    if (found === null) {
      throw new Error("The notes field is gone");
    }
    return found;
  };
  return {
    sent,
    answer,
    field,
    enter: () => {
      act(() => {
        field().focus();
      });
    },
    leave: () => {
      act(() => {
        field().blur();
      });
    },
  };
};

describe(useSavedField, () => {
  it("keeps the words and the focus when an earlier save is answered", () => {
    const notes = showNotes("Build ");
    notes.enter();
    const typedIn = notes.field();
    typedIn.value = "Build after the bridge";
    notes.answer("Build");
    expect(notes.field().value).toBe("Build after the bridge");
    expect(document.activeElement).toBe(typedIn);
    notes.leave();
    expect(notes.sent).toStrictEqual(["Build after the bridge"]);
  });

  it("shows text saved elsewhere once the field is left untouched", () => {
    const notes = showNotes("Start softly");
    notes.enter();
    notes.answer("Start with drums");
    expect(notes.field().value).toBe("Start softly");
    notes.leave();
    expect(notes.field().value).toBe("Start with drums");
    expect(notes.sent).toHaveLength(0);
  });
});
