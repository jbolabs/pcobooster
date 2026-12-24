import { useCallback, useRef } from "react";

const DOUBLE_CLICK_MS = 500;

/**
 * Says whether a press counts. Where acting on a row slides another one under the pointer, the
 * second half of a double click must not act on that one too.
 */
export const useDoubleClickGuard = (): (() => boolean) => {
  const pressedAt = useRef(Number.NEGATIVE_INFINITY);
  return useCallback(() => {
    const now = performance.now();
    if (now - pressedAt.current < DOUBLE_CLICK_MS) {
      return false;
    }
    pressedAt.current = now;
    return true;
  }, []);
};
