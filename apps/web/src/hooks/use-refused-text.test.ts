// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { useRefusedText } from "@/hooks/use-refused-text";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const refuse = async () => {
  await Promise.reject(new Error("Planning Center refused"));
};

const accept = async () => {
  await Promise.resolve();
};

/** An item's notes. Pressing the button saves "Drums in" in place of `saved`. */
const renderNotes = async (write: () => Promise<void>, saved: string) => {
  const Notes = () => {
    const refused = useRefusedText();
    return createElement(
      "button",
      {
        type: "button",
        onClick: () => {
          void refused.save("4826", "description", "Drums in", write);
        },
      },
      refused.textOf("4826", "description", saved) ?? saved
    );
  };
  const container = document.createElement("div");
  await act(async () => {
    await Promise.resolve();
    createRoot(container).render(createElement(Notes));
  });
  await act(async () => {
    container.querySelector("button")?.click();
    await Promise.resolve();
  });
  return container.textContent;
};

describe(useRefusedText, () => {
  it("shows what was typed after its save is refused", async () => {
    await expect(renderNotes(refuse, "Quiet start")).resolves.toBe("Drums in");
  });

  it("shows the saved text after a save that works", async () => {
    await expect(renderNotes(accept, "Quiet start")).resolves.toBe(
      "Quiet start"
    );
  });
});
