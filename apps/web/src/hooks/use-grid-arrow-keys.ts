import { useCallback } from "react";

import { controlTowards } from "@/lib/grid-arrow-keys";

const step = (event: KeyboardEvent) => {
  const { target, key, altKey, ctrlKey, metaKey, shiftKey } = event;
  if (
    !(target instanceof Element) ||
    altKey ||
    ctrlKey ||
    metaKey ||
    shiftKey
  ) {
    return;
  }
  const next = controlTowards(target, key);
  if (next !== undefined) {
    event.preventDefault();
    // A menu’s button would open it; Enter and Space still do.
    event.stopPropagation();
    next.focus({ preventScroll: true });
    // Focus alone leaves something half on screen where it is.
    next.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
};

/** A ref for a table whose controls the arrow keys move between once one has focus. */
export const useGridArrowKeys = () =>
  useCallback((table: HTMLTableElement | null) => {
    table?.addEventListener("keydown", step, { capture: true });
    return () => {
      table?.removeEventListener("keydown", step, { capture: true });
    };
  }, []);
