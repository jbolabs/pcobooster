// @vitest-environment happy-dom
import { act, createElement, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { usePersistOnClosePopover } from "@/hooks/use-persist-on-close-popover";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

/** Mounts its content one render late, as a phone's sheet does. */
const LateSheet = ({
  attach,
}: {
  attach: (element: HTMLDivElement | null) => void;
}) => {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    queueMicrotask(() => {
      setMounted(true);
    });
  }, []);
  return mounted
    ? createElement("div", { ref: attach }, createElement("input"))
    : null;
};

const Editor = () => {
  const { open, handleOpenChange, contentRef } = usePersistOnClosePopover({
    enterToClose: true,
  });
  return open
    ? createElement(LateSheet, { attach: contentRef })
    : createElement(
        "button",
        {
          type: "button",
          onClick: () => {
            handleOpenChange(true);
          },
        },
        "Edit"
      );
};

describe(usePersistOnClosePopover, () => {
  it("closes on Enter when nothing was typed first", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    await act(async () => {
      await Promise.resolve();
      createRoot(container).render(createElement(Editor));
    });
    await act(async () => {
      await Promise.resolve();
      container.querySelector("button")?.click();
    });
    expect(container.innerHTML).toBe("<div><input></div>");

    await act(async () => {
      await Promise.resolve();
      container
        .querySelector("input")
        ?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
        );
    });
    expect(container.textContent).toBe("Edit");
  });
});
